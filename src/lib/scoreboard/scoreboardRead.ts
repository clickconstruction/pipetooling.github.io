/**
 * The Scoreboard (punch list #466, step 2): what the page's one read hands over, and what the page counts of it.
 *
 * `scoreboard_permits` (migration `20261204083200`) answers every plumbing permit of the five cities, grouped, with
 * the city's own permit type on each entry, and the commercial jobs that name a plumber as the Market counts them.
 * The function leaves nothing out. This file is the rule for what counts:
 *
 * - **A permit counts when it is a building's own plumbing permit** (`countsAsPlumbing`): a general plumbing permit, or
 *   a plumbing type with no qualifier. Irrigation, gas, sewer, backflow and the rest are left out, the rule the skim,
 *   Builders and the Market already read by (`permit_is_building_plumbing`, `plumbingTypeOf`). A landscape company
 *   that pulls sprinkler permits is no plumber. Picked on 2026-12-04 with the call still open: one line here undoes it.
 * - **A name the city wrote for a building's applicant is no plumber's.** San Antonio writes the applicant on the
 *   plumbing row that rides a building permit's number.
 * - **A permit that names nobody counts for nobody.**
 *
 * What is left out is counted, so the page can say it. Pure: no React, no Supabase.
 */
import { val } from '../valuesInPlace'
import { plumbingTypeOf } from '../research/bidSite'
import { builderNameOfPermit } from '../research/permitBuilders'
import { reachDay, recordsReach } from '../research/permitReach'
import { MARKET_PERMIT_DAYS } from '../research/permitMarket'
import { OUR_SCORE_KEY, scoreSince, type CityPlace, type ScoreLine, type ScoreMeasure, type ScorePermit, type ScoreSpan, type Scoreboard } from './scoreboard'

/** One entry of the read's `permits`: the permits of one name, type and day in one city. */
export type ScorePermitEntry = { city: string; contact: string | null; permitType: string | null; filedOn: string | null; applicant: boolean; n: number }
/** One entry of the read's `jobs`: a commercial building permit that names a plumber. */
export type ScoreJobEntry = { city: string; plumber: string | null; filedOn: string | null; builderName: string | null; contact: string | null }
export type ScoreboardDoc = { permits: ScorePermitEntry[]; jobs: ScoreJobEntry[] }

export const NO_SCOREBOARD_DOC: ScoreboardDoc = { permits: [], jobs: [] }

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)
const day = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null)

/** The read's answer as the page holds it. Anything that is not the shape reads as nothing, never as a throw. */
export function parseScoreboardDoc(raw: unknown): ScoreboardDoc {
  const doc = (raw ?? {}) as { permits?: unknown; jobs?: unknown }
  const permits: ScorePermitEntry[] = []
  for (const e of Array.isArray(doc.permits) ? doc.permits : []) {
    if (!Array.isArray(e)) continue
    const city = text(e[0])
    const n = typeof e[5] === 'number' && Number.isFinite(e[5]) ? Math.max(0, Math.floor(e[5])) : 0
    if (city == null || n === 0) continue
    permits.push({ city, contact: text(e[1]), permitType: text(e[2]), filedOn: day(e[3]), applicant: e[4] === true, n })
  }
  const jobs: ScoreJobEntry[] = []
  for (const e of Array.isArray(doc.jobs) ? doc.jobs : []) {
    if (!Array.isArray(e)) continue
    const city = text(e[0])
    if (city == null) continue
    jobs.push({ city, plumber: text(e[1]), filedOn: day(e[2]), builderName: text(e[3]), contact: text(e[4]) })
  }
  return { permits, jobs }
}

/**
 * Whether a permit of kind plumbing is counted: the building's own plumbing permit. A blank type counts, as it does
 * in the database. One line to change when the call on irrigation, gas and sewer is answered the other way.
 */
export function countsAsPlumbing(permitType: string | null | undefined): boolean {
  if ((permitType ?? '').trim() === '') return true
  return plumbingTypeOf(permitType) === 'general'
}

/** Why a plumbing permit was not counted. The first that applies. */
export type LeftOutWhy = 'kind' | 'applicant' | 'unnamed'

function whyLeftOut(e: ScorePermitEntry): LeftOutWhy | null {
  if (!countsAsPlumbing(e.permitType)) return 'kind'
  if (e.applicant) return 'applicant'
  if (e.contact == null) return 'unnamed'
  return null
}

/**
 * The read as the two lists the ranking counts. `permits` is one `ScorePermit` a counted plumbing permit. `jobs` is
 * one a commercial job, with the builder it is for. The ranking is handed the list its measure reads.
 */
export function scorePermitsOf(doc: ScoreboardDoc): { permits: ScorePermit[]; jobs: ScorePermit[] } {
  const permits: ScorePermit[] = []
  for (const e of doc.permits) {
    if (whyLeftOut(e) != null) continue
    const one: ScorePermit = { city: e.city, plumber: e.contact, filed_on: e.filedOn, commercial: false, builder: null }
    for (let i = 0; i < e.n; i += 1) permits.push(one)
  }
  const jobs: ScorePermit[] = doc.jobs
    .filter((j) => j.plumber != null)
    .map((j) => ({ city: j.city, plumber: j.plumber, filed_on: j.filedOn, commercial: true, builder: builderNameOfPermit({ builder_name: j.builderName, contact: j.contact }) }))
  return { permits, jobs }
}

/** The list a measure reads. */
export function permitsForMeasure(lists: { permits: ScorePermit[]; jobs: ScorePermit[] }, measure: ScoreMeasure): ScorePermit[] {
  return measure === 'jobs' ? lists.jobs : lists.permits
}

/** How many plumbing permits a window left out, by why. */
export type LeftOut = Record<LeftOutWhy, number>

/** What was left out of the plumbing permits of one span, in one city or in all of them. */
export function leftOutOf(doc: ScoreboardDoc, o: { todayYmd: string; span: ScoreSpan; city?: string | null }): LeftOut {
  const since = scoreSince(o.todayYmd, o.span)
  const out: LeftOut = { kind: 0, applicant: 0, unnamed: 0 }
  for (const e of doc.permits) {
    if (e.filedOn == null || e.filedOn < since || e.filedOn > o.todayYmd) continue
    if (o.city != null && e.city !== o.city) continue
    const why = whyLeftOut(e)
    if (why) out[why] += e.n
  }
  return out
}

/**
 * Whom each plumber works for most, on the every-permit list. A plumber's own permit names no builder, so the list
 * takes the builder from the commercial jobs that name the same plumber. A plumber on no such job keeps none.
 */
export function withMostForFrom(board: Scoreboard, jobs: Scoreboard): Scoreboard {
  const byKey = new Map<string, string>()
  for (const l of jobs.lines) if (l.mostFor) byKey.set(l.key, l.mostFor)
  const lines = board.lines.map((l) => (l.mostFor ? l : { ...l, mostFor: byKey.get(l.key) ?? null }))
  return { ...board, lines, ours: lines.find((l) => l.key === OUR_SCORE_KEY) ?? null }
}

const count = (n: number): string => n.toLocaleString('en-US')
const list = (parts: readonly string[]): string => (parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`)

/** A city's chip: *San Antonio #19 · 21*, or what it says when it names nobody or does not name us. Values marked. */
export function cityChipWords(c: CityPlace): string {
  if (!c.named) return `${c.city}, no plumber named`
  if (c.place == null) return `${c.city}, not on it yet`
  return `${c.city} ${val('place', `#${c.place}`)} · ${val('count', count(c.count))}`
}

/** The line under the list that says what is counted. Values marked. */
export function countedWords(o: { measure: ScoreMeasure; total: number; cities: number; city?: string | null }): string {
  const name = o.total === 1 ? 'names' : 'name'
  const what =
    o.measure === 'jobs'
      ? `${val('total', `${count(o.total)} commercial ${o.total === 1 ? 'job' : 'jobs'}`)} that ${name} a plumber`
      : `${val('total', `${count(o.total)} plumbing ${o.total === 1 ? 'permit' : 'permits'}`)} that ${name} a plumber`
  if (o.city) return `Counted: ${what}, in ${o.city}.`
  return `Counted: ${what}, in the ${o.cities === 5 ? 'five' : count(o.cities)} cities we read, Austin to San Antonio.`
}

/** The line that says what the every-permit count left out. Null when nothing was. Values marked. */
export function leftOutWords(out: LeftOut): string | null {
  const parts: string[] = []
  if (out.kind > 0) parts.push(`${val('kind', count(out.kind))} irrigation, gas, sewer and other permits that are not a building's plumbing`)
  if (out.applicant > 0) parts.push(`${val('applicant', count(out.applicant))} that ${out.applicant === 1 ? 'carries' : 'carry'} the building permit's own applicant and no plumber`)
  if (out.unnamed > 0) parts.push(`${val('unnamed', count(out.unnamed))} that ${out.unnamed === 1 ? 'names' : 'name'} nobody`)
  return parts.length === 0 ? null : `Left out: ${list(parts)}.`
}

/** The line that names the cities whose permits name no plumber. Null when every city names some. */
export function unnamedCitiesWords(cities: readonly CityPlace[]): string | null {
  const silent = cities.filter((c) => !c.named).map((c) => c.city)
  if (silent.length === 0) return null
  return `${list(silent)} ${silent.length === 1 ? 'names' : 'name'} no plumber on a permit, so ${silent.length === 1 ? 'it adds' : 'they add'} nothing.`
}

/** The line that says how far back a twelve-month count can see, a city at a time. Null when every city reaches a year. */
export function reachLineWords(starts: ReadonlyArray<{ city: string; recordsStartYmd: string | null }>, todayYmd: string): string | null {
  const short = starts
    .map((s) => ({ city: s.city, reach: recordsReach(s.recordsStartYmd, todayYmd, MARKET_PERMIT_DAYS) }))
    .filter((s) => s.reach.sinceYmd != null && !s.reach.whole)
    .map((s) => `${s.city} since ${reachDay(s.reach.sinceYmd as string, todayYmd)}`)
  if (short.length === 0) return null
  return `Our records do not reach twelve months everywhere yet: ${list(short)}.`
}

/** The names counted as ours, as one line. Values marked. */
export function ourNamesWords(names: readonly string[]): string {
  if (names.length === 0) return 'No counted permit carries a name that is ours.'
  return `Counted as ours: ${list(names.map((n) => val('name', n)))}.`
}

/** Under the switch on its commercial side: why that count is thin where a city writes the applicant. */
export const COMMERCIAL_NOTE = 'A commercial job is a building permit whose plumbing permit names a plumber. San Antonio writes the applicant on most of them, so few are counted there.'

/** How many plumbers the list opens on when no row is ours. */
export const SCORE_TOP_WITHOUT_US = 25

/**
 * The rows the list draws and the press under it. With a row of ours the list runs from first place down to us, and
 * the press shows the plumbers below. With none it opens on the first twenty-five, and the press shows them all.
 */
export function listShown(board: Scoreboard, open: boolean): { shown: ScoreLine[]; press: string | null } {
  if (board.ours) {
    const at = board.lines.indexOf(board.ours)
    const below = board.lines.length - at - 1
    if (below === 0) return { shown: board.lines, press: null }
    return { shown: open ? board.lines : board.lines.slice(0, at + 1), press: belowPressWords(below, open) }
  }
  if (board.lines.length <= SCORE_TOP_WITHOUT_US) return { shown: board.lines, press: null }
  return open
    ? { shown: board.lines, press: `Show the first ${SCORE_TOP_WITHOUT_US} only` }
    : { shown: board.lines.slice(0, SCORE_TOP_WITHOUT_US), press: `Show all ${count(board.lines.length)} plumbers` }
}

/** The press that shows the plumbers below us, and the one that hides them. */
export function belowPressWords(below: number, open: boolean): string {
  if (open) return 'Hide the plumbers below us'
  return `Show the ${count(below)} ${below === 1 ? 'plumber' : 'plumbers'} below us`
}
