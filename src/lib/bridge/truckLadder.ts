/**
 * The truck ladder (punch list #442, a spike for the owner to walk). The owner wants to grow from the trucks that go
 * out now to ten a week. A truck is a set number of people, and it needs a set amount of work sold every week to stay
 * busy. So the plan is a ladder, and the ladder is one rule: a step is a truck count times that amount, and the people
 * a step needs is the truck count times the people to a truck. The page stores the rule and never a table.
 *
 * In: the work sold a week over the page's window, the people in the field, the two inputs of the rule, and the jobs
 * with no price. Out: the trucks the work fills, the trucks the company runs, the next step, dollars to go, a state,
 * the ladder's rows, the Talent card's sentence with each value marked by `val`, and the one move for the first screen.
 *
 * The two defaults are round placeholders. The owner's real rule is typed into the app, never into the repo.
 *
 * Pure: no React, no supabase, no clock.
 */
import { shortUsd } from './calls'
import { val } from '../valuesInPlace'

/** People to a truck, until the owner sets it. */
export const TRUCK_PEOPLE_DEFAULT = 2
/** Work sold a week that keeps one truck busy, until the owner sets it. A placeholder, not a real figure. */
export const TRUCK_WEEKLY_USD_DEFAULT = 10_000
/** The top of the ladder. Whether this is a third setting is the walk's question 5. */
export const TRUCK_GOAL_DEFAULT = 10
/** How near the next step the line turns amber: within one tenth of that step. The walk's question 3. */
export const TRUCK_CLOSE_SHARE = 0.1

export type TruckLadderInput = {
  /** Work sold a week over the window (`soldPerWeekUsd`, `buildPace.ts`). Null when the page has not read it. */
  soldPerWeekUsd: number | null
  /** People who clocked field time in the last 7 days. */
  fieldPeople: number
  peoplePerTruck: number
  weeklyUsdPerTruck: number
  /** Open jobs with no price. They count as zero in work sold, so the line is marked ≈ while any are open. */
  unpricedJobs: number
  /** How many weeks the sold figure covers: the page's window. A figure over a step has already held this long. */
  weeks: number
  goalTrucks?: number
}

/**
 * - `short`: the work sold fills fewer trucks than the company runs. That points at Market and Sales, not at hiring.
 * - `level`: the work fills the trucks that run, and the next step is not near.
 * - `close`: the same, within one tenth of the next step.
 * - `ready`: the work sold has stayed over the next step. The first screen gains the move.
 * - `unread`: nothing to read yet.
 */
export type TruckState = 'unread' | 'short' | 'level' | 'close' | 'ready'

export type TruckStep = { trucks: number; usd: number; people: number }

export type TruckRow = TruckStep & {
  mark: 'now' | 'next' | 'goal' | null
  /** How much of the step's bar the work sold fills, 0 to 1. Only the step the company stands on and the next one fill. */
  fill: number
  /** People to hire to reach the step, from the people in the field today. Never under zero. */
  hire: number
}

export type TruckLadder = {
  state: TruckState
  /** Trucks the work sold fills. */
  filled: number
  /** Trucks the company runs: people in the field over people to a truck. The walk's question 1. */
  runs: number
  next: TruckStep | null
  toGoUsd: number | null
  approx: boolean
  rows: TruckRow[]
  /** The Talent card's sentence, each value marked by `val`. Empty when unread. */
  line: string
  /** The line under the ladder: what the work sold figure is. */
  foot: string
  /** The first screen's move, only in the ready state. */
  move: { title: string; why: string } | null
}

const UNREAD: TruckLadder = { state: 'unread', filled: 0, runs: 0, next: null, toGoUsd: null, approx: false, rows: [], line: '', foot: '', move: null }

const ORDINALS = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth']
const ordinal = (n: number): string => ORDINALS[n] ?? `${n}th`
const trucksWord = (n: number): string => (n === 1 ? 'truck' : 'trucks')
const peopleWord = (n: number): string => (n === 1 ? 'person' : 'people')

/** A typed setting as a whole number over zero and no more than `max`, or the fallback. */
export function parseTruckSetting(raw: string | null | undefined, fallback: number, max: number): number {
  const n = Number(String(raw ?? '').replace(/[$,\s]/g, ''))
  return Number.isFinite(n) && n >= 1 && n <= max ? Math.round(n) : fallback
}

/** The steps the ladder draws: now, next, one more, then every second step, and the goal always. */
function rowCounts(from: number, goal: number): number[] {
  const start = Math.max(1, from)
  if (start >= goal) return [start, start + 1]
  const out = [start, start + 1, start + 2].filter((n) => n <= goal)
  for (let n = start + 4; n < goal; n += 2) out.push(n)
  if (!out.includes(goal)) out.push(goal)
  return out
}

export function buildTruckLadder(input: TruckLadderInput): TruckLadder {
  const per = input.weeklyUsdPerTruck
  const crew = input.peoplePerTruck
  const sold = input.soldPerWeekUsd
  if (sold == null || !(per > 0) || !(crew > 0)) return UNREAD
  const goal = input.goalTrucks ?? TRUCK_GOAL_DEFAULT
  const filled = Math.floor(Math.max(0, sold) / per)
  const runs = Math.floor(Math.max(0, input.fieldPeople) / crew)
  const step = (trucks: number): TruckStep => ({ trucks, usd: trucks * per, people: trucks * crew })

  const short = filled < runs
  const ready = filled > runs
  // Short: the step the company already runs is the one the work does not reach. Otherwise the next truck.
  const next = step(short ? runs : runs + 1)
  const toGoUsd = Math.max(0, next.usd - sold)
  const state: TruckState = short ? 'short' : ready ? 'ready' : toGoUsd <= next.usd * TRUCK_CLOSE_SHARE ? 'close' : 'level'
  const approx = input.unpricedJobs > 0

  const fills = `${approx ? '≈ ' : ''}Work sold fills ${val('filled', String(filled))} ${trucksWord(filled)}.`
  const line =
    state === 'short'
      ? `${fills} You run ${val('runs', String(runs))}. Truck ${next.trucks} needs ${val('step', shortUsd(next.usd))} a week, ${val('toGo', shortUsd(toGoUsd))} short.`
      : state === 'ready'
        ? `${fills} You run ${val('runs', String(runs))}. Truck ${next.trucks} is covered.`
        : `${fills} Truck ${next.trucks} at ${val('step', shortUsd(next.usd))} a week, ${val('toGo', shortUsd(toGoUsd))} to go.`

  const rows: TruckRow[] = rowCounts(runs, goal).map((trucks) => {
    const s = step(trucks)
    const mark: TruckRow['mark'] = trucks === Math.max(1, runs) ? 'now' : trucks === Math.max(1, runs) + 1 ? 'next' : trucks === goal ? 'goal' : null
    const fill = mark === 'now' || mark === 'next' ? Math.max(0, Math.min(1, sold / s.usd)) : 0
    return { ...s, mark, fill, hire: Math.max(0, s.people - input.fieldPeople) }
  })

  const weeksWords = `${input.weeks} ${input.weeks === 1 ? 'week' : 'weeks'}`
  const move = state === 'ready' ? { title: `Hire for truck ${next.trucks}`, why: `Sold ${shortUsd(sold)} a week for ${weeksWords}. That fills a ${ordinal(next.trucks)} truck: ${crew} ${peopleWord(crew)}.` } : null
  return { state, filled, runs, next, toGoUsd, approx, rows, line, foot: `Sold ${shortUsd(sold)} a week over the last ${weeksWords}.`, move }
}
