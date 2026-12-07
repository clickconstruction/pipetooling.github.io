/**
 * The Scoreboard (punch list #466, step 1): our permits beside every other plumber's across the five
 * cities, numbered from first place down. One list, our row in it, our share, the next place up and
 * what it takes, and our place in each city. Nothing on screen reads this yet.
 *
 * The plumbers are counted through `plumbersCounted`, the fold the Market's *who holds the work* uses,
 * so one city's first five here are the five Market draws. A name is ours by `isOurName` and nothing
 * looser, since a wrong *ours* hides a lost job. Every name that is ours counts as one row.
 * Pure: no React, no Supabase.
 */
import { val } from '../valuesInPlace'
import { marketPermitsSince } from '../research/permitMarket'
import { plumberKey, plumbersCounted } from '../research/permitMarketShape'
import { ymdPlusDays } from '../research/permitResearch'
import { isOurName, type OurNameKeys } from '../research/ourNames'
import { OUR_SCORE_KEY } from '../../../supabase/functions/_shared/scoreboardMonth'

/** One permit that names a plumber, as the count reads it. */
export type ScorePermit = {
  city: string
  /** The plumber as the city wrote it. A permit with none is not counted. */
  plumber: string | null
  filed_on: string | null
  /** It sits on a commercial building permit: the commercial count takes only these. */
  commercial: boolean
  /** The builder the job is for, when the permit says. */
  builder?: string | null
}

/** What is counted: every plumbing permit, or only the commercial jobs a plumber is named on. */
export type ScoreMeasure = 'permits' | 'jobs'
/** How far back: twelve months, 90 days, or this month. */
export type ScoreSpan = 'year' | 'ninety' | 'month'

/** The page opens on every permit over twelve months, the owner's answer of 2026-12-01 under call 1. The tab's place never leaves these. */
export const SCORE_OPENS_ON: { measure: ScoreMeasure; span: ScoreSpan } = { measure: 'permits', span: 'year' }

export const SCORE_MEASURE_WORDS: Record<ScoreMeasure, string> = { permits: 'Every plumbing permit', jobs: 'Commercial jobs only' }
export const SCORE_SPAN_WORDS: Record<ScoreSpan, string> = { year: '12 months', ninety: '90 days', month: 'This month' }

/** The first day a span counts. Twelve months is the Market's own twelve months. */
export function scoreSince(todayYmd: string, span: ScoreSpan): string {
  if (span === 'year') return marketPermitsSince(todayYmd)
  if (span === 'ninety') return ymdPlusDays(todayYmd, -90)
  return `${todayYmd.slice(0, 7)}-01`
}

/** One row of the list. */
export type ScoreLine = {
  /** First place is 1. Two plumbers with the same count share a place, and the next place is skipped. */
  place: number
  key: string
  name: string
  count: number
  /** Its part of everything counted, 0 to 1. */
  share: number
  ours: boolean
  /** The builder it is named with most, when the permits say. */
  mostFor: string | null
}

/** What the next place up would take. */
export type NextPlaceUp = {
  /** How many more permits put us past the plumber just above. */
  more: number
  /** That plumber, and what they have. */
  name: string
  count: number
  /** The place we would then hold. */
  place: number
}

export type Scoreboard = {
  /** Every permit counted. The rows' shares add up to it. */
  total: number
  /** Every plumber, the most first. */
  lines: ScoreLine[]
  /** Our row, or null when no counted permit names us. */
  ours: ScoreLine | null
  nextUp: NextPlaceUp | null
  /** The names on the permits that counted as ours, so a missing one is seen. */
  ourNames: string[]
}

export type ScoreOptions = {
  ourKeys: OurNameKeys
  todayYmd: string
  measure?: ScoreMeasure
  span?: ScoreSpan
  /** One city, or every city when null. */
  city?: string | null
  /** What our row is called. The spelling written most when not given. */
  ourName?: string | null
}

/** The key our one row stands under. No city writes a name that keys to it. The morning pull keeps our place under it too, so its home is under the edge functions. */
export { OUR_SCORE_KEY }

function counted(permits: readonly ScorePermit[], o: ScoreOptions): ScorePermit[] {
  const since = scoreSince(o.todayYmd, o.span ?? SCORE_OPENS_ON.span)
  const measure = o.measure ?? SCORE_OPENS_ON.measure
  return permits.filter(
    (p) => (p.plumber ?? '').trim() !== '' && p.filed_on != null && p.filed_on >= since && p.filed_on <= o.todayYmd && (measure === 'permits' || p.commercial) && (o.city == null || p.city === o.city),
  )
}

/** The name written most, the first seen on a tie. Null when there is none. */
function mostWritten(names: Iterable<string | null | undefined>): string | null {
  const counts = new Map<string, number>()
  for (const written of names) {
    const name = (written ?? '').trim()
    if (name !== '') counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  let best: string | null = null
  let n = 0
  for (const [name, count] of counts) {
    if (count > n) {
      best = name
      n = count
    }
  }
  return best
}

/**
 * The list. Every plumber the counted permits name, the most first, each with a place and a share. The
 * names that are ours are one row. The place is by count alone: a tie shares a place.
 */
export function scoreboard(permits: readonly ScorePermit[], o: ScoreOptions): Scoreboard {
  const rows = counted(permits, o)
  const mine = rows.filter((p) => isOurName(p.plumber, o.ourKeys))
  const theirs = rows.filter((p) => !isOurName(p.plumber, o.ourKeys))
  const total = rows.length

  const others = plumbersCounted(theirs.map((p) => p.plumber))
  // Whom each plumber is named with, to say the builder it plumbs most for.
  const buildersOf = new Map<string, Array<string | null | undefined>>()
  for (const p of theirs) {
    const key = plumberKey(p.plumber ?? '')
    const list = buildersOf.get(key) ?? []
    buildersOf.set(key, list)
    list.push(p.builder)
  }

  const unplaced: Array<Omit<ScoreLine, 'place' | 'share'>> = others.map((l) => ({ key: l.key, name: l.name, count: l.jobs, ours: false, mostFor: mostWritten(buildersOf.get(l.key) ?? []) }))
  const ourNames = [...new Set(mine.map((p) => (p.plumber ?? '').trim()))].sort((a, b) => a.localeCompare(b))
  if (mine.length > 0) {
    unplaced.push({ key: OUR_SCORE_KEY, name: (o.ourName ?? '').trim() || (mostWritten(mine.map((p) => p.plumber)) ?? ''), count: mine.length, ours: true, mostFor: mostWritten(mine.map((p) => p.builder)) })
  }
  // The most first. On a tie our row stands first, then by name, so the list reads the same every time.
  unplaced.sort((a, b) => b.count - a.count || Number(b.ours) - Number(a.ours) || a.name.localeCompare(b.name))

  const lines: ScoreLine[] = []
  for (const [i, l] of unplaced.entries()) {
    const above = lines[i - 1]
    lines.push({ ...l, place: above && above.count === l.count ? above.place : i + 1, share: total > 0 ? l.count / total : 0 })
  }
  const ours = lines.find((l) => l.ours) ?? null
  return { total, lines, ours, nextUp: ours ? nextPlaceUp(lines, ours) : null, ourNames }
}

/** What it takes to pass the plumber just above us: one more than the gap. Null in first place. */
export function nextPlaceUp(lines: readonly ScoreLine[], ours: ScoreLine): NextPlaceUp | null {
  let above: ScoreLine | null = null
  for (const l of lines) if (!l.ours && l.count > ours.count && (above == null || l.count < above.count || (l.count === above.count && l.name.localeCompare(above.name) < 0))) above = l
  if (!above) return null
  const then = ours.count + (above.count - ours.count + 1)
  return { more: above.count - ours.count + 1, name: above.name, count: above.count, place: 1 + lines.filter((l) => !l.ours && l.count > then).length }
}

/** The list as the page opens: first place down to us. With no row of ours, the whole list. */
export function linesDownToUs(board: Scoreboard): { shown: ScoreLine[]; below: number } {
  if (!board.ours) return { shown: board.lines, below: 0 }
  const at = board.lines.indexOf(board.ours)
  return { shown: board.lines.slice(0, at + 1), below: board.lines.length - at - 1 }
}

/** Our place in one city. */
export type CityPlace = {
  city: string
  /** Whether the city's counted permits name any plumber. A city that names none adds nothing to the count. */
  named: boolean
  place: number | null
  plumbers: number
  count: number
}

/** Our place in each city, in the order the cities are given. */
export function placeByCity(permits: readonly ScorePermit[], cities: readonly string[], o: Omit<ScoreOptions, 'city'>): CityPlace[] {
  return cities.map((city) => {
    const board = scoreboard(permits, { ...o, city })
    return { city, named: board.total > 0, place: board.ours?.place ?? null, plumbers: board.lines.length, count: board.ours?.count ?? 0 }
  })
}

/** A share too small to say at one decimal. The words Builders and People write for the same case (`builderShare.ts`). */
export const SHARE_TOO_SMALL_WORDS = 'under 0.1%'
/**
 * A share to one decimal. A plumber with a permit has a part, so a part that would round to nothing reads
 * *under 0.1%* and never *0%* (finding 894: over a thousand rows of one to five permits each read 0% of a year).
 */
const pct = (share: number): string => {
  if (share > 0 && share * 100 < 0.05) return SHARE_TOO_SMALL_WORDS
  return `${Math.round(share * 1000) / 10}%`
}
/** A count in the measure's own noun: permits, or the commercial jobs a plumber is named on. */
const countedWords = (n: number, measure: ScoreMeasure): string => `${n.toLocaleString('en-US')} ${measure === 'jobs' ? (n === 1 ? 'job' : 'jobs') : n === 1 ? 'permit' : 'permits'}`
const plumbersWords = (n: number): string => `${n.toLocaleString('en-US')} ${n === 1 ? 'plumber' : 'plumbers'}`

/** What rides the tab: *#14*. Null when nothing names us. */
export function placePill(board: Scoreboard): string | null {
  return board.ours ? `#${board.ours.place}` : null
}

/** Under our place: *of 212 plumbers*, our count and our share. Values marked. */
export function ourPlaceWords(board: Scoreboard, measure: ScoreMeasure = SCORE_OPENS_ON.measure): string {
  if (!board.ours) return `No counted ${measure === 'jobs' ? 'job' : 'permit'} names us. ${val('plumbers', plumbersWords(board.lines.length))} ${board.lines.length === 1 ? 'is' : 'are'} on the list.`
  return `of ${val('plumbers', plumbersWords(board.lines.length))}. ${val('count', countedWords(board.ours.count, measure))}, ${val('share', pct(board.ours.share))} of all of it.`
}

/** *3 more permits passes Marlow Mechanical, who has 40.* Values marked. */
export function nextUpWords(board: Scoreboard, measure: ScoreMeasure = SCORE_OPENS_ON.measure): string {
  if (!board.ours) return `A ${measure === 'jobs' ? 'job' : 'permit'} that names us puts us on the list.`
  if (!board.nextUp) return 'Nobody is above us.'
  const n = board.nextUp
  return `${val('more', `${n.more.toLocaleString('en-US')} more ${measure === 'jobs' ? (n.more === 1 ? 'job' : 'jobs') : n.more === 1 ? 'permit' : 'permits'}`)} passes ${val('name', n.name)}, who has ${val('count', n.count.toLocaleString('en-US'))}.`
}

/** A share as the bar says it: 4.2%, or *under 0.1%* for a part too small to say. */
export const shareWords = pct
