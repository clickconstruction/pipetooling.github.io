/**
 * The Scoreboard (punch list #466, step 4): our place by month, as the page and the tab read it off
 * `scoreboard_months`. The morning pull keeps one row a calendar month (`supabase/functions/_shared/scoreboardMonth.ts`).
 * This file turns those rows into the line on the third tile, the places moved since last month, for us and for
 * every plumber on the list, and the small value the Scoreboard's tab carries.
 *
 * One count is kept: the one the page opens on, every plumbing permit over twelve months in all five cities. So the
 * places moved are drawn on that view alone (`isOpeningView`), and the tab's value never follows a switch.
 *
 * Pure: no React, no Supabase.
 */
import { val } from '../valuesInPlace'
import { SCORE_OPENS_ON, type ScoreMeasure, type ScoreSpan } from './scoreboard'

/** One month's row, less every plumber's place. */
export type ScoreMonth = {
  /** The first day of the month. */
  month: string
  /** The day the count was made. */
  asOf: string
  /** Our place that morning, or null when no counted permit named us. */
  place: number | null
  plumbers: number
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])-01$/
const wholeNumber = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)

/** The rows as the page holds them, the oldest first. A row that is not the shape is left out, never a throw. */
export function parseScoreMonths(raw: unknown): ScoreMonth[] {
  const out: ScoreMonth[] = []
  for (const r of Array.isArray(raw) ? raw : []) {
    if (r == null || typeof r !== 'object') continue
    const row = r as { month?: unknown; as_of?: unknown; place?: unknown; plumbers?: unknown }
    if (typeof row.month !== 'string' || !MONTH.test(row.month)) continue
    const place = wholeNumber(row.place)
    out.push({ month: row.month, asOf: typeof row.as_of === 'string' ? row.as_of.slice(0, 10) : row.month, place: place != null && place >= 1 ? place : null, plumbers: wholeNumber(row.plumbers) ?? 0 })
  }
  return out.sort((a, b) => a.month.localeCompare(b.month))
}

/** A month's `places` as the page holds it: every plumber's place by key. Anything else is nothing. */
export function parseMonthPlaces(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [key, v] of Object.entries(raw as Record<string, unknown>)) {
    const place = wholeNumber(v)
    if (place != null && place >= 1) out[key] = place
  }
  return out
}

/** The first day of a day's month. */
export function monthOfDay(ymd: string): string {
  return `${ymd.slice(0, 7)}-01`
}

/** The first day of the month `back` months before a month. */
export function monthsBefore(month: string, back: number): string {
  const y = Number(month.slice(0, 4))
  const m = Number(month.slice(5, 7)) - 1 - back
  const year = y + Math.floor(m / 12)
  const mon = ((m % 12) + 12) % 12
  return `${String(year).padStart(4, '0')}-${String(mon + 1).padStart(2, '0')}-01`
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** *November*. */
export function monthName(month: string): string {
  return MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? month
}
/** *November 2026*. */
export function monthYearWords(month: string): string {
  return `${monthName(month)} ${month.slice(0, 4)}`
}

/** Whether the page is on the one count the record is kept by: every permit, twelve months, all five cities. */
export function isOpeningView(measure: ScoreMeasure, span: ScoreSpan, city: string | null): boolean {
  return measure === SCORE_OPENS_ON.measure && span === SCORE_OPENS_ON.span && city == null
}

/** How many months the line reads. */
export const SCORE_LINE_MONTHS = 12

/** One point of the line. A month with no row, or with no place of ours, is a gap. */
export type MonthPoint = { month: string; place: number | null }

/** The line: the twelve months that end with today's, the oldest first. */
export function monthLine(rows: readonly ScoreMonth[], todayYmd: string): MonthPoint[] {
  const byMonth = new Map(rows.map((r) => [r.month, r.place]))
  const last = monthOfDay(todayYmd)
  const out: MonthPoint[] = []
  for (let back = SCORE_LINE_MONTHS - 1; back >= 0; back -= 1) {
    const month = monthsBefore(last, back)
    out.push({ month, place: byMonth.get(month) ?? null })
  }
  return out
}

/** The months of the line that hold a place of ours. */
export function placedPoints(line: readonly MonthPoint[]): Array<{ month: string; place: number; at: number }> {
  const out: Array<{ month: string; place: number; at: number }> = []
  for (const [at, p] of line.entries()) if (p.place != null) out.push({ month: p.month, place: p.place, at })
  return out
}

/**
 * The line as an SVG path's points, up is better: first place sits at the top. Null with fewer than two months that
 * hold a place, since one point is no line.
 */
export function sparkPoints(line: readonly MonthPoint[], width: number, height: number): { points: string; last: { x: number; y: number } } | null {
  const placed = placedPoints(line)
  if (placed.length < 2) return null
  const lo = Math.min(...placed.map((p) => p.place))
  const hi = Math.max(...placed.map((p) => p.place))
  const spread = Math.max(1, hi - lo)
  const pad = 4
  const xy = placed.map((p) => ({ x: Math.round(((p.at * width) / (line.length - 1)) * 10) / 10, y: Math.round((pad + ((p.place - lo) * (height - 2 * pad)) / spread) * 10) / 10 }))
  return { points: xy.map((p) => `${p.x},${p.y}`).join(' '), last: xy[xy.length - 1]! }
}

/** What a screen reader hears for the line. */
export function sparkName(line: readonly MonthPoint[]): string {
  const placed = placedPoints(line)
  if (placed.length === 0) return 'Our place by month'
  return `Our place by month: ${placed.map((p) => `${monthName(p.month)} #${p.place}`).join(', ')}`
}

/** Under the line: where it starts, or why there is no line yet. Values marked. */
export function monthLineWords(line: readonly MonthPoint[], rows: readonly ScoreMonth[]): string {
  const placed = placedPoints(line)
  if (placed.length >= 2) return `${val('place', `#${placed[0]!.place}`)} in ${val('month', monthYearWords(placed[0]!.month))}. Up is better.`
  if (placed.length === 1) return `${val('place', `#${placed[0]!.place}`)} in ${val('month', monthYearWords(placed[0]!.month))}. The line draws from the second month on record.`
  if (rows.length > 0) return 'No month on record names us yet. A month is kept each morning the permits are read.'
  return 'No month is on record yet. The first is kept the next morning the permits are read.'
}

/** What the record counts, said once on the tile, since the tile does not follow the switches. */
export const MONTH_LINE_COUNT_WORDS = 'By every plumbing permit, twelve months, all five cities.'

/** Last month's row, or null when that month was not kept. */
export function lastMonthRow(rows: readonly ScoreMonth[], todayYmd: string): ScoreMonth | null {
  const month = monthsBefore(monthOfDay(todayYmd), 1)
  return rows.find((r) => r.month === month) ?? null
}

/** How many places a row moved against an earlier place: up is above nothing, down below it. Null when either is missing. */
export function placesMoved(nowPlace: number | null | undefined, thenPlace: number | null | undefined): number | null {
  if (nowPlace == null || thenPlace == null) return null
  return thenPlace - nowPlace
}

/**
 * Under our place: how far we moved since last month. Null when there is nothing to say: no place of ours now, or
 * the page is off the count the record is kept by. Values marked.
 */
export function ourMovedWords(o: { nowPlace: number | null; rows: readonly ScoreMonth[]; todayYmd: string; opening: boolean }): string | null {
  if (!o.opening || o.nowPlace == null) return null
  const month = monthsBefore(monthOfDay(o.todayYmd), 1)
  const then = lastMonthRow(o.rows, o.todayYmd)
  const moved = placesMoved(o.nowPlace, then?.place)
  if (moved == null) return `No place of ours is on record for ${monthName(month)}.`
  if (moved === 0) return `The same place as ${val('month', monthName(month))}.`
  const n = Math.abs(moved)
  return `${val('moved', `${moved > 0 ? 'Up' : 'Down'} ${n.toLocaleString('en-US')} ${n === 1 ? 'place' : 'places'}`)} since ${val('month', monthName(month))}.`
}

/** One cell of the list's *Moved* column. */
export type MovedCell = { words: string; tone: 'up' | 'down' | 'none'; name: string }

/** A row's cell: *▲ 2*, *▼ 1*, or a dot for no change and for a plumber last month did not hold. */
export function movedCell(moved: number | null): MovedCell {
  if (moved == null) return { words: '·', tone: 'none', name: 'Not on last month’s list' }
  if (moved === 0) return { words: '·', tone: 'none', name: 'No change' }
  const n = Math.abs(moved).toLocaleString('en-US')
  return moved > 0 ? { words: `▲ ${n}`, tone: 'up', name: `Up ${n}` } : { words: `▼ ${n}`, tone: 'down', name: `Down ${n}` }
}

/** Whether the list draws its *Moved* column: on the count the record is kept by, with a last month on record. */
export function showsMoved(opening: boolean, lastMonthPlaces: Readonly<Record<string, number>>): boolean {
  return opening && Object.keys(lastMonthPlaces).length > 0
}

export type ScoreboardPill = { text: string; description: string }

/** Only this month's place can stand alone. Date the previous month's reading even across New Year. */
export function tabPill(newest: ScoreMonth | null | undefined, todayYmd: string): ScoreboardPill | null {
  if (newest?.place == null) return null
  const current = monthOfDay(todayYmd)
  const rank = `#${newest.place.toLocaleString('en-US')}`
  if (newest.month === current) return { text: rank, description: `our place ${rank}` }
  if (newest.month !== monthsBefore(current, 1)) return null
  return {
    text: `${monthName(newest.month).slice(0, 3)} ${rank}`,
    description: `our place in ${monthYearWords(newest.month)} was ${rank}`,
  }
}

export function tabPillName(tabName: string, pill: ScoreboardPill): string {
  return `${tabName}, ${pill.description}`
}
