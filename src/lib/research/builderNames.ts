/**
 * Permits, Builders: two names on permits that a person says are one company (punch list #465, step 6, the
 * owner's answer of 2026-12-07). A company's page stands on its key, and two spellings the key does not fold
 * are two pages. A person's word is kept in `builder_name_answers`, append-only: *same*, *not_same* or
 * *taken_back* on a pair of names. This file folds those rows into companies, adds the rows of one company on
 * Builders up, offers the names that look like one, and writes the words. No React, no Supabase.
 *
 * What the fold keeps to:
 *   - No read on the database honours an answer. The rows of one company are added up here, so a take-back
 *     needs nothing on the database.
 *   - The newest row for a pair of names is the state, whichever way round it was written.
 *   - *Same* is followed through: a name tied to a second, and the second to a third, are one company.
 *   - The company goes by the name with the most permits. Its page opens from any of its names.
 *   - Dollars are added as each name's row counts them. One job filed under two of the names at one address
 *     adds its value under each: the database folds a job by one key.
 */
import { calendarYmdInAppTzFromIso } from '../../utils/dateUtils'
import { plainSentence, val } from '../valuesInPlace'
import { nameLikeness, searchNames, type Likeness } from './nameLikeness'
import { builderName, type BuilderRow, type FoldedName } from './permitBuilders'
import { reachDay } from './permitReach'

export type BuilderNameAnswer = 'same' | 'not_same' | 'taken_back'

/** One row of `builder_name_answers`. */
export type BuilderNameAnswerRow = {
  id: string
  builder_key: string
  other_key: string
  answer: BuilderNameAnswer
  name: string
  other_name: string
  answered_by: string
  answered_at: string
}

/** Two keys as one, whichever way round they are given. */
export function namePairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

/** An answer that stands on a pair of names. */
export type NamePair = { pair: string; a: string; b: string; answer: 'same' | 'not_same'; by: string; at: string }

/** Every answer that stands, turned to face the names. */
export type NamesBook = {
  /** The pairs a person said are one company, the oldest first. */
  same: NamePair[]
  /** The pairs a person said are two companies. */
  apart: Set<string>
  /** A name's key to every key of its company, itself among them, in order. Only the names tied to another. */
  companyOf: Map<string, string[]>
  /** A key to the name it was last drawn under. */
  names: Map<string, string>
}

export const EMPTY_NAMES_BOOK: NamesBook = { same: [], apart: new Set(), companyOf: new Map(), names: new Map() }

/** The answers as Builders reads them: the newest row of each pair stands, and a take-back clears it. */
export function namesBook(rows: readonly BuilderNameAnswerRow[]): NamesBook {
  const ordered = [...rows].filter((r) => r.builder_key && r.other_key && r.builder_key !== r.other_key).sort((x, y) => x.answered_at.localeCompare(y.answered_at) || x.id.localeCompare(y.id))
  const newest = new Map<string, BuilderNameAnswerRow>()
  const names = new Map<string, string>()
  for (const r of ordered) {
    newest.set(namePairKey(r.builder_key, r.other_key), r)
    if (r.name.trim()) names.set(r.builder_key, r.name.trim())
    if (r.other_name.trim()) names.set(r.other_key, r.other_name.trim())
  }
  const same: NamePair[] = []
  const apart = new Set<string>()
  for (const [pair, r] of newest) {
    if (r.answer === 'taken_back') continue
    const [a, b] = r.builder_key < r.other_key ? [r.builder_key, r.other_key] : [r.other_key, r.builder_key]
    if (r.answer === 'same') same.push({ pair, a, b, answer: 'same', by: r.answered_by, at: r.answered_at })
    else apart.add(pair)
  }
  same.sort((x, y) => x.at.localeCompare(y.at) || x.pair.localeCompare(y.pair))

  // *Same* followed through: each name points at the first name of its company.
  const head = new Map<string, string>()
  const find = (k: string): string => {
    let at = k
    while (head.get(at) !== undefined && head.get(at) !== at) at = head.get(at) as string
    return at
  }
  for (const p of same) {
    const [ra, rb] = [find(p.a), find(p.b)]
    head.set(p.a, ra)
    head.set(p.b, rb)
    if (ra !== rb) head.set(ra < rb ? rb : ra, ra < rb ? ra : rb)
  }
  const groups = new Map<string, string[]>()
  for (const k of head.keys()) {
    const root = find(k)
    groups.set(root, [...(groups.get(root) ?? []), k])
  }
  const companyOf = new Map<string, string[]>()
  for (const keys of groups.values()) {
    if (keys.length < 2) continue
    const sorted = [...keys].sort()
    for (const k of sorted) companyOf.set(k, sorted)
  }
  return { same, apart, companyOf, names }
}

/** Every key of a name's company, itself among them. A name tied to no other is alone. */
export function companyKeys(book: NamesBook, key: string): string[] {
  return book.companyOf.get(key) ?? [key]
}


const newestDay = (days: ReadonlyArray<string | null | undefined>): string | null => {
  const known = days.filter((d): d is string => Boolean(d)).sort()
  return known[known.length - 1] ?? null
}

/** Which of a company's rows it goes by: the most permits, then the newest permit, then the key. */
function headRow(rows: readonly BuilderRow[]): BuilderRow {
  return [...rows].sort((x, y) => y.permits - x.permits || (y.last_permit_on ?? '').localeCompare(x.last_permit_on ?? '') || x.key.localeCompare(y.key))[0] as BuilderRow
}

/** The rows of one company as one row. */
function oneRow(rows: readonly BuilderRow[], keys: readonly string[], book: NamesBook): BuilderRow {
  const head = headRow(rows)
  const others = rows.filter((r) => r.key !== head.key)
  const sum = (pick: (r: BuilderRow) => number): number => rows.reduce((n, r) => n + pick(r), 0)
  // The plumber the company's permits name most. The same plumber under two names is counted once over.
  const byPlumber = new Map<string, number>()
  for (const r of rows) if (r.plumber) byPlumber.set(r.plumber, (byPlumber.get(r.plumber) ?? 0) + r.plumber_jobs)
  const plumber = [...byPlumber.entries()].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))[0] ?? null
  // The newest mark on any of its names is the company's: an Avoid on a folded name must not drop out of sight.
  const marked = rows.filter((r) => r.mark != null).sort((x, y) => (y.mark_at ?? '').localeCompare(x.mark_at ?? ''))[0] ?? head
  const declares = rows.some((r) => r.declared != null)
  const out: BuilderRow = {
    ...head,
    kind: head.kind ?? others.find((r) => r.kind != null)?.kind ?? null,
    mark: marked.mark,
    mark_reason: marked.mark_reason,
    mark_by_name: marked.mark_by_name,
    mark_at: marked.mark_at,
    permits: sum((r) => r.permits),
    open: sum((r) => r.open),
    last_permit_on: newestDay(rows.map((r) => r.last_permit_on)),
    plumber: plumber ? plumber[0] : null,
    plumber_jobs: plumber ? plumber[1] : 0,
    bids: sum((r) => r.bids),
    won: sum((r) => r.won),
    last_bid_on: newestDay(rows.map((r) => r.last_bid_on)),
    keys: [head.key, ...keys.filter((k) => k !== head.key)],
    folded: keys
      .filter((k) => k !== head.key)
      .map((k) => {
        const r = rows.find((x) => x.key === k)
        return { key: k, name: r ? builderName(r) : (book.names.get(k) ?? k), permits: r?.permits ?? 0, open: r?.open ?? 0 }
      })
      .sort((x, y) => y.permits - x.permits || x.name.localeCompare(y.name)),
  }
  if (rows.some((r) => r.declared !== undefined)) out.declared = declares ? rows.reduce((n, r) => n + Number(r.declared ?? 0), 0) : null
  if (rows.some((r) => r.declared_permits !== undefined)) out.declared_permits = sum((r) => r.declared_permits ?? 0)
  if (rows.some((r) => r.cities !== undefined)) out.cities = [...new Set(rows.flatMap((r) => r.cities ?? []))].sort()
  return out
}

/**
 * Builders' rows with one row a company: the rows of names a person said are one are added up, where the
 * first of them stood on the list. A row no answer touches comes back as it was. A company with one name on
 * the list still carries its other names, so its page can list them and take one back.
 */
export function foldBuilderRows(rows: readonly BuilderRow[], book: NamesBook): BuilderRow[] {
  if (book.companyOf.size === 0) return [...rows]
  const out: BuilderRow[] = []
  const done = new Set<string>()
  for (const r of rows) {
    const keys = book.companyOf.get(r.key)
    if (!keys) {
      out.push(r)
      continue
    }
    if (done.has(r.key)) continue
    for (const k of keys) done.add(k)
    out.push(oneRow(rows.filter((x) => keys.includes(x.key)), keys, book))
  }
  return out
}

/** The row a key opens: its own, or the company's a person folded it into. */
export function rowOfKey<R extends BuilderRow>(rows: readonly R[], key: string): R | null {
  return rows.find((r) => r.key === key) ?? rows.find((r) => r.keys?.includes(key)) ?? null
}

/** Every key a row stands for. */
export function keysOfRow(row: Pick<BuilderRow, 'key' | 'keys'>): string[] {
  return row.keys && row.keys.length > 0 ? row.keys : [row.key]
}

/** A name that may be the same company, with why. */
export type LikelyName = { key: string; name: string; permits: number; open: number; likeness: Likeness }

/** The most names offered at once. */
export const LIKELY_NAMES_MAX = 5

/**
 * The names on the list that look like this company and are not yet answered: not its own, and not a name
 * a person said is another company. The closest first, then the most permits.
 */
export function likelyNames(row: BuilderRow, rows: readonly BuilderRow[], book: NamesBook, limit = LIKELY_NAMES_MAX): LikelyName[] {
  const own = keysOfRow(row)
  const mine = [builderName(row), ...(row.folded ?? []).map((f) => f.name)]
  const out: LikelyName[] = []
  for (const r of rows) {
    if (r.key === row.key) continue
    const theirs = keysOfRow(r)
    if (theirs.some((k) => own.some((o) => book.apart.has(namePairKey(o, k))))) continue
    let best: Likeness | null = null
    for (const m of mine) {
      const l = nameLikeness(m, builderName(r))
      if (l && (!best || l.grade > best.grade)) best = l
    }
    if (best) out.push({ key: r.key, name: builderName(r), permits: r.permits, open: r.open, likeness: best })
  }
  return out.sort((x, y) => y.likeness.grade - x.likeness.grade || y.permits - x.permits || x.name.localeCompare(y.name)).slice(0, limit)
}

/** The pairs a take-back of one name writes on: every tie that stands between it and another name of the company. */
export function tiesOfName(book: NamesBook, key: string): NamePair[] {
  return book.same.filter((p) => p.a === key || p.b === key)
}

/**
 * The names that leave a page when one name is taken back: the name itself, and any name that was tied to
 * the company only through it. `pageKey` is the name the page goes by.
 */
export function leavesWith(book: NamesBook, pageKey: string, key: string): string[] {
  const left = book.same.filter((p) => p.a !== key && p.b !== key)
  const reach = new Set<string>([pageKey])
  for (let grew = true; grew; ) {
    grew = false
    for (const p of left) {
      if (reach.has(p.a) !== reach.has(p.b)) {
        reach.add(p.a)
        reach.add(p.b)
        grew = true
      }
    }
  }
  return companyKeys(book, pageKey).filter((k) => !reach.has(k))
}

const permitsWords = (n: number): string => `${val('permits', String(n))} ${n === 1 ? 'permit' : 'permits'}`

/** "4 permits, 2 open" · "no permit on this list". */
export function foldedCountWords(n: Pick<FoldedName, 'permits' | 'open'>): string {
  if (n.permits <= 0) return 'no permit on this list'
  return n.open > 0 ? `${permitsWords(n.permits)}, ${val('open', String(n.open))} open` : permitsWords(n.permits)
}

/** "Folded in by Dana Whitlock, Dec 7." Null when no tie on the name stands. */
export function foldedByWords(book: NamesBook, key: string, todayYmd: string, people: ReadonlyMap<string, string>): string | null {
  const ties = tiesOfName(book, key)
  const tie = ties[ties.length - 1]
  if (!tie) return null
  const who = (people.get(tie.by) ?? '').trim()
  const day = reachDay(calendarYmdInAppTzFromIso(tie.at), todayYmd)
  return `Folded in${who ? ` by ${val('by', who)}` : ''}${day ? `, ${val('on', day)}` : ''}.`
}

/** What the confirm window says before a name is folded in. */
export function foldConfirmWords(pageName: string, other: Pick<FoldedName, 'name' | 'permits' | 'open'>): { title: string; body: string; confirmLabel: string } {
  return {
    title: `Is ${other.name} the same company?`,
    body: `${other.name} has ${plainSentence(foldedCountWords(other))}. They will count under ${pageName}, on this page and on the Builders list. You can take it back.`,
    confirmLabel: `Fold in ${other.name}`,
  }
}

/** What the confirm window says before a name is taken back. `others` are the names that leave with it. */
export function takeBackConfirmWords(pageName: string, name: string, others: readonly string[]): { title: string; body: string; confirmLabel: string } {
  const also = others.length === 0 ? '' : others.length === 1 ? ` ${others[0]} was tied through it and leaves too.` : ` ${others.length} names were tied through it and leave too.`
  return {
    title: `Take ${name} back?`,
    body: `${name} will stand apart from ${pageName} again, with a page of its own.${also}`,
    confirmLabel: `Take ${name} back`,
  }
}

/** The most names a search of the list shows. */
export const FOUND_NAMES_MAX = 8

/** The names a search finds on the list, never the company's own. Every word typed must begin a word of the name. */
export function findNames(query: string, row: BuilderRow, rows: readonly BuilderRow[], limit = FOUND_NAMES_MAX): Array<Pick<FoldedName, 'key' | 'name' | 'permits' | 'open'>> {
  const found = searchNames(
    query,
    rows.filter((r) => r.key !== row.key).map((r) => ({ key: r.key, name: builderName(r), permits: r.permits, lastOn: r.last_permit_on, kind: r.kind })),
    limit,
  )
  return found.map((f) => ({ key: f.key, name: f.name, permits: f.permits, open: rows.find((r) => r.key === f.key)?.open ?? 0 }))
}

/** The box's fixed words. */
export const FOLD_WORDS = {
  press: 'Fold in another name',
  done: 'Done',
  same: 'Same company',
  notThem: 'Not them',
  takeBack: 'Take back',
  byWord: 'Folded in on a person’s word',
  likely: 'Looks like the same company',
  search: 'Find a name on permits',
  hint: 'A name that is missing here has a page of its own. Fold it in to count its permits here.',
  none: 'No name on this list matches. Try fewer letters.',
  folded: (name: string): string => `${name} is folded in. Its permits count here now.`,
  apart: (name: string): string => `${name} is kept apart. It will not be offered here again.`,
  tookBack: (name: string): string => `${name} stands apart again.`,
} as const
