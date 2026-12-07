/**
 * The Scoreboard's row of the month (punch list #466, step 4): our place among the plumbers the permits name, as
 * `permit-pull` counts it each morning and keeps it on `scoreboard_months`.
 *
 * The page at `/scoreboard` counts a year of permits in the browser (`src/lib/scoreboard`). This is the same count
 * for the one view the page opens on and the tab carries: every plumbing permit, twelve months back from the day,
 * all five cities. It reads the answer of `scoreboard_permits`, the page's own read, so the two count the same
 * permits by the same rule, and `src/lib/scoreboard/scoreboardMonth.test.ts` holds the two to one answer.
 *
 * What counts: a building's own plumbing permit (`plumbingTypeOf`, a blank type counts), that does not carry the
 * building permit's own applicant, and that names somebody. A name is ours by the feed's own key (`builderKeyOf`)
 * and nothing looser. Every name that is ours is one row. Two spellings of one keyed name are one plumber.
 * Two plumbers with one count share a place.
 *
 * Pure: no I/O.
 */
import { builderKeyOf, nameKey } from './permitLookup.ts'
import { plumbingTypeOf } from './plumbingType.ts'

/** The `app_settings` key of the names a person added as ours: JSON `{ "names": string[] }` in `value_text`. */
export const SCOREBOARD_OUR_NAMES_KEY = 'permit_our_names_v1'
/** The `app_settings` key of the company as paper bills name it: JSON with `companyName` in `value_text`. */
export const SCOREBOARD_ISSUER_KEY = 'physical_invoice_issuer_v1'

/** The key our one row stands under, on the page's list and in a month's `places`. No city writes a name that keys to it. */
export const OUR_SCORE_KEY = '::ours'

/** How far back the count reads: the Market's own twelve months. */
export const SCOREBOARD_MONTH_DAYS = 365

/** The key a plumber's permits fold on: the name as `research_name_key` keys it, else the name in lower case. */
export function plumberKey(plumber: string): string {
  const written = plumber.trim()
  return nameKey(written) ?? written.toLowerCase()
}

/** The first day the count of a day reads. */
export function scoreboardMonthSince(todayYmd: string): string {
  const d = new Date(`${todayYmd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - SCOREBOARD_MONTH_DAYS)
  return d.toISOString().slice(0, 10)
}

/** The first day of a day's month. */
export function monthOf(ymd: string): string {
  return `${ymd.slice(0, 7)}-01`
}

function parsed(valueText: string | null | undefined): unknown {
  if (!valueText) return null
  try {
    return JSON.parse(valueText)
  } catch {
    return null
  }
}

/**
 * The key of every name that is us, from the two settings as they are stored: the names a person added on
 * Settings → Company, and the company name on paper bills. The browser's `ourNameKeys` over the same two rows.
 */
export function ourKeysFromSettings(namesValueText: string | null | undefined, issuerValueText: string | null | undefined): Set<string> {
  const keys = new Set<string>()
  const names = parsed(namesValueText)
  const list = names && typeof names === 'object' && !Array.isArray(names) ? (names as { names?: unknown }).names : null
  for (const item of Array.isArray(list) ? list : []) {
    if (typeof item !== 'string') continue
    const key = builderKeyOf(item.replace(/\s+/g, ' ').trim())
    if (key != null) keys.add(key)
  }
  const issuer = parsed(issuerValueText)
  const company = issuer && typeof issuer === 'object' ? (issuer as { companyName?: unknown }).companyName : null
  const companyKey = typeof company === 'string' ? builderKeyOf(company.trim()) : null
  if (companyKey != null) keys.add(companyKey)
  return keys
}

/** One row of `scoreboard_months`, less the time it was written. */
export type ScoreboardMonthRow = {
  /** The first day of the month. */
  month: string
  /** The day the count was made. */
  as_of: string
  /** Our place, first is 1. Null when no counted permit names us. */
  place: number | null
  plumbers: number
  our_count: number
  total: number
  /** Every plumber's place by key. Ours is under `OUR_SCORE_KEY`. */
  places: Record<string, number>
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)
const day = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null)

/**
 * The row of a day's month, from the answer of `scoreboard_permits` for the twelve months back from that day.
 * Only `permits` is read: `[city, contact, permit_type, filed_on, applicant, n]`. Anything that is not the shape
 * counts for nothing, never a throw.
 */
export function scoreboardMonthRow(raw: unknown, ourKeys: ReadonlySet<string>, todayYmd: string): ScoreboardMonthRow {
  const since = scoreboardMonthSince(todayYmd)
  const doc = (raw ?? {}) as { permits?: unknown }
  const theirs = new Map<string, number>()
  let mine = 0
  let total = 0
  for (const e of Array.isArray(doc.permits) ? doc.permits : []) {
    if (!Array.isArray(e)) continue
    const n = typeof e[5] === 'number' && Number.isFinite(e[5]) ? Math.max(0, Math.floor(e[5])) : 0
    const contact = text(e[1])
    const type = text(e[2])
    const filedOn = day(e[3])
    if (text(e[0]) == null || n === 0 || contact == null || e[4] === true) continue
    if (type != null && plumbingTypeOf(type) !== 'general') continue
    if (filedOn == null || filedOn < since || filedOn > todayYmd) continue
    total += n
    const key = ourKeys.size > 0 ? builderKeyOf(contact) : null
    if (key != null && ourKeys.has(key)) mine += n
    else theirs.set(plumberKey(contact), (theirs.get(plumberKey(contact)) ?? 0) + n)
  }
  const counts = [...theirs.values()]
  // First is 1, and a tie shares a place: one more than the rows with a larger count.
  const placeOf = (count: number): number => 1 + counts.filter((c) => c > count).length + (mine > count ? 1 : 0)
  const places: Record<string, number> = {}
  for (const [key, count] of theirs) places[key] = placeOf(count)
  if (mine > 0) places[OUR_SCORE_KEY] = placeOf(mine)
  return {
    month: monthOf(todayYmd),
    as_of: todayYmd,
    place: mine > 0 ? placeOf(mine) : null,
    plumbers: theirs.size + (mine > 0 ? 1 : 0),
    our_count: mine,
    total,
    places,
  }
}
