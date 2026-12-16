/**
 * Permits, Builders: who holds the work (punch list #465, step 1). Two shares beside every name: the
 * dollars declared on its commercial building permits as a part of every dollar declared on the list,
 * and its permits as a part of every permit. Dollars say who holds the big work, and the count says who
 * is busy. Each share is a part of the list as it was read, so every row's shares add up to the whole.
 *
 * Three things a share here is not, and the screen says so:
 *   - It is a part of the permits we hold, not of the market. A name can hold work no city shows us.
 *   - Declared value is the filer's own number. Some leave it blank, and a name whose permits declare
 *     nothing has a permits bar and no dollars bar.
 *   - An application and the permit issued from it are two rows, and both add their dollars.
 *
 * A name is *ours* when we priced a job for it in two years (`bids`, which `research_builders_v2` and
 * `withAnsweredBids` already count by that rule) or a person tied it to a customer. No React, no Supabase.
 */
import { pluralNoun } from '../batchWords'
import { val } from '../valuesInPlace'
import { builderName, type BuilderRow } from './permitBuilders'
import { reachDay, recordsReach } from './permitReach'

// ---------- Every city at once ----------

/** The picker's value for every city at once. Never a city's name. */
export const EVERY_CITY = '*'
const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
/** "All five cities", by how many the pull reads. */
export function everyCityWords(howMany: number): string {
  return `All ${COUNT_WORDS[howMany] ?? String(howMany)} cities`
}

// ---------- Ours, or not ours yet ----------

export type BuilderOurs = 'everyone' | 'ours' | 'not_ours'
export const BUILDER_OURS: readonly BuilderOurs[] = ['everyone', 'ours', 'not_ours']
export const BUILDER_OURS_WORDS: Record<BuilderOurs, string> = { everyone: 'Everyone', ours: 'Ours', not_ours: 'Not ours yet' }

/** Ours: a bid from us in two years, or a person's word that ties the name to a customer. */
export function isOurs(row: Pick<BuilderRow, 'key' | 'bids'>, tiedKeys: ReadonlySet<string>): boolean {
  return row.bids > 0 || tiedKeys.has(row.key)
}

// ---------- The two shares ----------

export type BuilderShare = {
  /** The dollars declared on the name's permits. Null when none of them declares any. */
  dollars: number | null
  /** Its part of every dollar declared on the list, 0 to 1. Null when the name declares nothing. */
  dollarsShare: number | null
  /** Its part of every permit on the list, 0 to 1. */
  permitsShare: number
  /** 1 is the most. Names level with each other share a rank. Null where the share is. */
  dollarsRank: number | null
  permitsRank: number
  ours: boolean
}

function declaredOf(row: Pick<BuilderRow, 'declared'>): number | null {
  const d = row.declared == null ? null : Number(row.declared)
  return d != null && Number.isFinite(d) && d > 0 ? d : null
}

/** Every name's two shares and its rank on each, keyed by the name's key. The whole list, never a filtered one. */
export function builderShares(rows: readonly BuilderRow[], tiedKeys: ReadonlySet<string> = new Set()): Map<string, BuilderShare> {
  let allDollars = 0
  let allPermits = 0
  for (const r of rows) {
    allDollars += declaredOf(r) ?? 0
    allPermits += r.permits
  }
  const out = new Map<string, BuilderShare>()
  for (const r of rows) {
    const dollars = declaredOf(r)
    out.set(r.key, {
      dollars,
      dollarsShare: dollars == null || allDollars === 0 ? null : dollars / allDollars,
      permitsShare: allPermits === 0 ? 0 : r.permits / allPermits,
      dollarsRank: dollars == null ? null : 1 + rows.filter((o) => (declaredOf(o) ?? 0) > dollars).length,
      permitsRank: 1 + rows.filter((o) => o.permits > r.permits).length,
      ours: isOurs(r, tiedKeys),
    })
  }
  return out
}

/** "12.8%", "under 0.1%" for a part too small to say, "none declared" for a name with no dollars. */
export function shareWords(share: number | null): string {
  if (share == null) return 'none declared'
  const pct = share * 100
  if (pct > 0 && pct < 0.05) return 'under 0.1%'
  return `${pct.toFixed(1)}%`
}

/** The longest share drawn, of either kind, so both bars of every row are cut to one measure. */
export function longestShare(shares: Iterable<Pick<BuilderShare, 'dollarsShare' | 'permitsShare'>>): number {
  let max = 0
  for (const s of shares) max = Math.max(max, s.dollarsShare ?? 0, s.permitsShare)
  return max
}

/** A bar's width in pixels: the longest share drawn is `full`, and any share at all shows. */
export function barWidth(share: number | null, longest: number, full = 90): number {
  if (share == null || share <= 0 || longest <= 0) return 0
  return Math.max(2, Math.round((full * share) / longest))
}

// ---------- The chips ----------

export function buildersOfOurs(rows: readonly BuilderRow[], shares: ReadonlyMap<string, BuilderShare>, which: BuilderOurs): BuilderRow[] {
  if (which === 'everyone') return [...rows]
  return rows.filter((r) => (shares.get(r.key)?.ours ?? false) === (which === 'ours'))
}

export function oursCounts(rows: readonly BuilderRow[], shares: ReadonlyMap<string, BuilderShare>): Record<BuilderOurs, number> {
  const ours = rows.filter((r) => shares.get(r.key)?.ours).length
  return { everyone: rows.length, ours, not_ours: rows.length - ours }
}

/** "10 drawn here of 212 companies". Both counts are values. */
export function drawnWords(drawn: number, all: number): string {
  return `${val('drawn', drawn.toLocaleString('en-US'))} drawn here of ${val('all', all.toLocaleString('en-US'))} ${pluralNoun(['company', 'companies'], all)}`
}

// ---------- Sorting on any column ----------

export type BuilderSortBy = 'name' | 'permits' | 'open' | 'dollars' | 'permit_share' | 'plumber' | 'bids'
export type BuilderSort = { by: BuilderSortBy; /** Most first, or Z to A. */ down: boolean }
/** The list opens on who holds the most dollars. */
export const DEFAULT_BUILDER_SORT: BuilderSort = { by: 'dollars', down: true }
/** A name and a plumber start A to Z. A number starts with the most. */
const STARTS_DOWN: Record<BuilderSortBy, boolean> = { name: false, plumber: false, permits: true, open: true, dollars: true, permit_share: true, bids: true }

/** A press on a heading: the lit one turns round, another starts the way its column reads best. */
export function pressSort(now: BuilderSort, pressed: BuilderSortBy): BuilderSort {
  return now.by === pressed ? { by: pressed, down: !now.down } : { by: pressed, down: STARTS_DOWN[pressed] }
}

/** The mark a lit heading carries, and nothing on the others. */
export function sortMark<K extends string>(sort: { by: K; down: boolean }, column: K): string {
  return sort.by !== column ? '' : sort.down ? ' ▾' : ' ▴'
}

/** What a heading tells a screen reader about the order. */
export function ariaSortOf<K extends string>(sort: { by: K; down: boolean }, column: K): 'ascending' | 'descending' | 'none' {
  return sort.by !== column ? 'none' : sort.down ? 'descending' : 'ascending'
}

/**
 * The rows in the order a heading asks for. A name with nothing to sort by (no dollars declared, no
 * plumber named) goes last whichever way the column runs. Names level on the column keep the order the
 * list was read in, most permits first.
 */
export function sortBuilders(rows: readonly BuilderRow[], shares: ReadonlyMap<string, BuilderShare>, sort: BuilderSort): BuilderRow[] {
  const text = (r: BuilderRow): string | null => {
    const t = (sort.by === 'name' ? builderName(r) : (r.plumber ?? '')).trim()
    return t === '' ? null : t.toLowerCase()
  }
  const number = (r: BuilderRow): number | null => {
    if (sort.by === 'permits' || sort.by === 'permit_share') return r.permits
    if (sort.by === 'open') return r.open
    if (sort.by === 'bids') return r.bids
    return shares.get(r.key)?.dollars ?? null
  }
  const asText = sort.by === 'name' || sort.by === 'plumber'
  const turn = sort.down ? -1 : 1
  return rows
    .map((row, at) => ({ row, at }))
    .sort((a, b) => {
      const x = asText ? text(a.row) : number(a.row)
      const y = asText ? text(b.row) : number(b.row)
      if (x == null || y == null) return x == null && y == null ? a.at - b.at : x == null ? 1 : -1
      const cmp = typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)
      return cmp === 0 ? a.at - b.at : cmp * turn
    })
    .map((x) => x.row)
}

// ---------- Where the records start ----------

/**
 * The line under the list. A count covers a year at most, and less in a city whose records start
 * later: each such city is named with its day. Null while no city's start is known.
 */
export function recordsStartWords(starts: ReadonlyArray<{ city: string; startYmd: string | null }>, todayYmd: string): string | null {
  const known = starts.filter((s) => s.startYmd != null)
  if (known.length === 0) return null
  const short = known.map((s) => ({ city: s.city, reach: recordsReach(s.startYmd, todayYmd) })).filter((s) => !s.reach.whole && s.reach.sinceYmd != null)
  if (short.length === 0) return 'Every count here covers the last year.'
  const days = short.map((s) => `${s.city} on ${val('day', reachDay(s.reach.sinceYmd as string, todayYmd))}`)
  const list = days.length === 1 ? days[0] : `${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}`
  return `The records here start in ${list}. A count covers a year at most, and less where the records start later.`
}
