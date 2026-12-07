/**
 * Permits, Builders, the People side (punch list #465, step 4): the same permits Builders counts, by the person
 * who filed them. A city writes one line a permit, such as "Ada Brook, Brookline Build". The database counts the
 * permits by the company's key and that line (`research_builder_contacts`), and this file splits each line into
 * its person and its company with `contactParts`, the one copy of that rule.
 *
 * Who is on the People side: a name from a line that names a person and a company both. A line that is one name
 * alone is the builder itself, as a company's profile already reads it (`filers` in `builderProfile.ts`), and it
 * stays on the Companies side.
 *
 * A person's page holds only what the permits say: the name, the company on the line, and the jobs. Nothing about
 * a private person is looked up, marked or noted. No React, no Supabase.
 */
import { contactParts, nameKey } from '../../../supabase/functions/_shared/permitLookup'
import { pluralNoun } from '../batchWords'
import { val } from '../valuesInPlace'
import type { BuilderOurs, BuilderShare } from './builderShare'
import { builderName, type BuilderRow } from './permitBuilders'

// ---------- The read ----------

/** One line of `research_builder_contacts`: a company's key, one line a city wrote, and that line's permits. */
export type ContactLine = {
  key: string
  contact: string | null
  permits: number
  open: number
  last_permit_on: string | null
  /** The dollars declared on the line's permits. Null when none declares any. */
  declared: number | null
  declared_permits: number
  cities: string[]
}

const count = (v: unknown): number => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}
const dollars = (v: unknown): number | null => {
  if (v == null) return null
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** The lines of the read's one value, `{"lines": [...]}`. Anything that is not a line with a key is dropped. */
export function contactLinesOf(value: unknown): ContactLine[] {
  const lines = (value as { lines?: unknown } | null)?.lines
  if (!Array.isArray(lines)) return []
  const out: ContactLine[] = []
  for (const raw of lines) {
    if (raw == null || typeof raw !== 'object') continue
    const l = raw as Record<string, unknown>
    const key = typeof l.key === 'string' ? l.key.trim() : ''
    if (!key) continue
    out.push({
      key,
      contact: typeof l.contact === 'string' && l.contact.trim() !== '' ? l.contact.trim() : null,
      permits: count(l.permits),
      open: count(l.open),
      last_permit_on: typeof l.last_permit_on === 'string' ? l.last_permit_on.slice(0, 10) : null,
      declared: dollars(l.declared),
      declared_permits: count(l.declared_permits),
      cities: Array.isArray(l.cities) ? l.cities.filter((c): c is string => typeof c === 'string' && c !== '') : [],
    })
  }
  return out
}

// ---------- The people ----------

/** One company a person files for, with that person's own permits there. */
export type PersonCompany = {
  /** The company's key, which opens its profile. */
  key: string
  name: string
  permits: number
  open: number
  lastPermitOn: string | null
  declared: number | null
  /** Whether the company is ours, as Builders says it. */
  ours: boolean
  /** Our bids with the company in two years, as Builders counts them. */
  bids: number
  won: number
}

export type PersonRow = {
  /** The person's name as a key: lower-case letters and digits. It rides the address. */
  key: string
  /** The name as the city wrote it, on the most permits. */
  name: string
  permits: number
  open: number
  lastPermitOn: string | null
  /** The dollars declared on the permits the person filed. Null when none declares any. */
  declared: number | null
  /** Its part of every dollar declared on Builders, 0 to 1. Null when the person's permits declare nothing. */
  dollarsShare: number | null
  /** Its part of every permit on Builders, 0 to 1. */
  permitsShare: number
  /** The companies the person files for, the most permits first. */
  companies: PersonCompany[]
  /** Ours when a company the person files for is ours. */
  ours: boolean
  cities: string[]
}

const newer = (a: string | null, b: string | null): string | null => (a == null ? b : b == null ? a : a >= b ? a : b)
const sum = (a: number | null, b: number | null): number | null => (a == null ? b : b == null ? a : a + b)

/** The fewest letters and digits a person's name holds, spaces and marks aside: *J* and *LP* are not people. */
export const PERSON_KEY_MIN = 3

/**
 * The people on the lines, the most permits first. `builders` is the Builders list, which names each company
 * and says how many bids we priced for it, and `shares` says which of them is ours. The two shares are parts
 * of every line read, so a person's share reads against a company's on the other side.
 */
export function peopleOf(lines: readonly ContactLine[], builders: readonly BuilderRow[], shares: ReadonlyMap<string, Pick<BuilderShare, 'ours'>>): PersonRow[] {
  const byKey = new Map(builders.map((b) => [b.key, b]))
  // A name a person folded into a company (punch list #465, step 6) is that company here too: its lines count under the company's row.
  const companyOf = new Map<string, string>()
  for (const b of builders) for (const k of b.keys ?? []) companyOf.set(k, b.key)
  let allPermits = 0
  let allDollars = 0
  for (const l of lines) {
    allPermits += l.permits
    allDollars += l.declared ?? 0
  }
  type Building = { key: string; spellings: Map<string, number>; companies: Map<string, PersonCompany>; cities: Set<string> }
  const people = new Map<string, Building>()
  for (const l of lines) {
    const { person, company } = contactParts(l.contact)
    if (!person || !company || l.permits === 0) continue
    const key = nameKey(person)
    // A name of one or two letters is not a person (finding 989): a feed's first initial before the company, or a
    // suffix like LP read as a name. Every such line folded under one "person" with unrelated companies beneath it.
    // The line stays on the Companies side, where its permits and dollars are counted as before.
    if (!key || key.length < PERSON_KEY_MIN) continue
    const p = people.get(key) ?? { key, spellings: new Map(), companies: new Map(), cities: new Set() }
    people.set(key, p)
    p.spellings.set(person, (p.spellings.get(person) ?? 0) + l.permits)
    for (const c of l.cities) p.cities.add(c)
    const companyKey = companyOf.get(l.key) ?? l.key
    const row = byKey.get(companyKey)
    const at = p.companies.get(companyKey) ?? { key: companyKey, name: row ? builderName(row) : company, permits: 0, open: 0, lastPermitOn: null, declared: null, ours: shares.get(companyKey)?.ours ?? false, bids: row?.bids ?? 0, won: row?.won ?? 0 }
    p.companies.set(companyKey, at)
    at.permits += l.permits
    at.open += l.open
    at.lastPermitOn = newer(at.lastPermitOn, l.last_permit_on)
    at.declared = sum(at.declared, l.declared)
  }
  const out: PersonRow[] = []
  for (const p of people.values()) {
    const companies = [...p.companies.values()].sort((a, b) => b.permits - a.permits || a.name.localeCompare(b.name))
    const permits = companies.reduce((n, c) => n + c.permits, 0)
    const declared = companies.reduce<number | null>((n, c) => sum(n, c.declared), null)
    const name = [...p.spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? p.key
    out.push({
      key: p.key,
      name,
      permits,
      open: companies.reduce((n, c) => n + c.open, 0),
      lastPermitOn: companies.reduce<string | null>((d, c) => newer(d, c.lastPermitOn), null),
      declared,
      dollarsShare: declared == null || allDollars === 0 ? null : declared / allDollars,
      permitsShare: allPermits === 0 ? 0 : permits / allPermits,
      companies,
      ours: companies.some((c) => c.ours),
      cities: [...p.cities].sort(),
    })
  }
  return out.sort((a, b) => b.permits - a.permits || a.name.localeCompare(b.name))
}

// ---------- The chips and the search ----------

/** The people whose name, or a company they file for, holds what was typed. */
export function peopleFound(people: readonly PersonRow[], search: string): PersonRow[] {
  const q = search.trim().toLowerCase()
  if (!q) return [...people]
  return people.filter((p) => p.name.toLowerCase().includes(q) || p.companies.some((c) => c.name.toLowerCase().includes(q)))
}

export function peopleOfOurs(people: readonly PersonRow[], which: BuilderOurs): PersonRow[] {
  if (which === 'everyone') return [...people]
  return people.filter((p) => p.ours === (which === 'ours'))
}

export function peopleOursCounts(people: readonly PersonRow[]): Record<BuilderOurs, number> {
  const ours = people.filter((p) => p.ours).length
  return { everyone: people.length, ours, not_ours: people.length - ours }
}

/** "10 drawn here of 347 people". Both counts are values. */
export function peopleDrawnWords(drawn: number, all: number): string {
  return `${val('drawn', drawn.toLocaleString('en-US'))} drawn here of ${val('all', all.toLocaleString('en-US'))} ${pluralNoun(['person', 'people'], all)}`
}

// ---------- Files for, and our bids ----------

/** The *Files for* cell: the one company's name, or how many. */
export function filesForWords(person: Pick<PersonRow, 'companies'>): string {
  const n = person.companies.length
  return n === 1 ? (person.companies[0]?.name ?? '') : `${n} companies`
}

/** Under a count of companies: the two with the most permits, then how many more. Null for one company. */
export function filesForNames(person: Pick<PersonRow, 'companies'>, max = 2): string | null {
  const names = person.companies.map((c) => c.name)
  if (names.length <= 1) return null
  const more = names.length - max
  return `${names.slice(0, max).join(', ')}${more > 0 ? ` and ${more} more` : ''}`
}

/** Our bids with the companies a person files for: "never", "4 priced, 1 won", or "3 with Halden Commercial" a company. */
export function personBidsWords(person: Pick<PersonRow, 'companies'>): string {
  const priced = person.companies.filter((c) => c.bids > 0)
  if (priced.length === 0) return 'never'
  if (person.companies.length === 1) {
    const c = priced[0] as PersonCompany
    return `${c.bids} priced, ${c.won === 0 ? 'none won' : `${c.won} won`}`
  }
  return priced.map((c) => `${c.bids} with ${c.name}`).join(', ')
}

const bidsOf = (p: Pick<PersonRow, 'companies'>): number => p.companies.reduce((n, c) => n + c.bids, 0)

// ---------- Sorting on any column ----------

export type PersonSortBy = 'name' | 'permits' | 'open' | 'dollars' | 'permit_share' | 'files' | 'bids'
export type PersonSort = { by: PersonSortBy; /** Most first, or Z to A. */ down: boolean }
/** The list opens on who files the most dollars, as the Companies side opens on who holds them. */
export const DEFAULT_PERSON_SORT: PersonSort = { by: 'dollars', down: true }
/** What a phone's sort picker offers, and what each heading is called. */
export const PERSON_SORT_WORDS: Record<PersonSortBy, string> = { dollars: 'Share of dollars', permit_share: 'Share of permits', permits: 'Permits', open: 'Open now', name: 'Name', files: 'Files for', bids: 'Our bids' }
const STARTS_DOWN: Record<PersonSortBy, boolean> = { name: false, permits: true, open: true, dollars: true, permit_share: true, files: true, bids: true }

/** A press on a heading: the lit one turns round, another starts the way its column reads best. */
export function pressPersonSort(now: PersonSort, pressed: PersonSortBy): PersonSort {
  return now.by === pressed ? { by: pressed, down: !now.down } : { by: pressed, down: STARTS_DOWN[pressed] }
}

/**
 * The people in the order a heading asks for. A person whose permits declare nothing goes last on the dollars
 * column whichever way it runs. People level on the column keep the order they came in, most permits first.
 */
export function sortPeople(people: readonly PersonRow[], sort: PersonSort): PersonRow[] {
  const number = (p: PersonRow): number | null => {
    if (sort.by === 'permits' || sort.by === 'permit_share') return p.permits
    if (sort.by === 'open') return p.open
    if (sort.by === 'files') return p.companies.length
    if (sort.by === 'bids') return bidsOf(p)
    return p.declared
  }
  const turn = sort.down ? -1 : 1
  return people
    .map((row, at) => ({ row, at }))
    .sort((a, b) => {
      if (sort.by === 'name') {
        const cmp = a.row.name.toLowerCase().localeCompare(b.row.name.toLowerCase())
        return cmp === 0 ? a.at - b.at : cmp * turn
      }
      const x = number(a.row)
      const y = number(b.row)
      if (x == null || y == null) return x == null && y == null ? a.at - b.at : x == null ? 1 : -1
      return x === y ? a.at - b.at : (x - y) * turn
    })
    .map((x) => x.row)
}

// ---------- A person's page ----------

/** The chip beside a person's name: "Files permits for 3 companies". */
export function personFilesWords(person: Pick<PersonRow, 'companies'>): string {
  const n = person.companies.length
  return `Files permits for ${n} ${pluralNoun(['company', 'companies'], n)}`
}

/** "named on 11 commercial permits in the last year, 6 of them with no plumber yet". The counts are values. */
export function personNamedWords(person: Pick<PersonRow, 'permits' | 'open'>): string {
  return `named on ${val('permits', person.permits.toLocaleString('en-US'))} commercial ${pluralNoun('permit', person.permits)} in the last year, ${val('open', person.open.toLocaleString('en-US'))} of them with no plumber yet`
}

/** The line at the foot of a person's page: what the page holds, and what it never will. */
export const PERSON_PAGE_FOOT = 'Only what the permits say: the name, the company on the line, and the jobs. Nothing about a private person is looked up.'
