/**
 * By address, across Documents (punch list #456, step 8). A job happens at an address, so the address is the surest
 * way back to its papers. This kernel says which place an address is, puts a list's rows under their addresses, and
 * says what is at a picked address.
 *
 * One rule decides *the same address*: `normalizeAddressKey` (`developments/notInIt.ts`), the cleaned form the
 * database writes too (`address_key`, held together by `addressKeyParity.test.ts`). Two spellings a person answered
 * **Same place** are one place as well (`lookAlikes.ts`). No list keeps a key of its own beside its address, and none
 * needs one: the key is worked out here from the address a row carries.
 *
 * Nothing drops out of a list. A row with no address stands in a last group that says so, and a row at two addresses,
 * as a supply invoice split over two jobs, stands under each.
 *
 * Pure: no React, no supabase.
 */
import { pluralNoun, type BatchNoun } from '../batchWords'
import { normalizeAddressKey } from '../developments/notInIt'
import { val } from '../valuesInPlace'
import type { AddressOnFile, AddressRow, AddressThing } from './addressesOnFile'
import type { PlaceAnswer } from './lookAlikes'

const oneSpace = (s: string | null | undefined): string => (s ?? '').trim().replace(/\s+/g, ' ')

/** The place each cleaned key stands for. Two keys with the same place are one address. */
export type Places = {
  /** The place of a key: the smallest key of everything answered Same place with it, or the key itself. */
  of: (key: string) => string
  /** Every key that is one place with `key`, itself included, in order. */
  keysOf: (key: string) => string[]
}

/**
 * The places the kept answers make. **Same place** joins two keys, and a key joined to a second is joined to all the
 * second is joined to, as `samePlaceKeys` reads them. **Not the same** joins nothing. It is built once for a list, so
 * a list of two hundred rows walks the answers once and not two hundred times.
 */
export function placesOf(answers: ReadonlyArray<PlaceAnswer> = []): Places {
  const next = new Map<string, string[]>()
  const link = (from: string, to: string) => {
    const have = next.get(from)
    if (have) have.push(to)
    else next.set(from, [to])
  }
  for (const a of answers) {
    if (!a.same || !a.keyA || !a.keyB) continue
    link(a.keyA, a.keyB)
    link(a.keyB, a.keyA)
  }
  const placeOf = new Map<string, string>()
  const members = new Map<string, string[]>()
  for (const start of next.keys()) {
    if (placeOf.has(start)) continue
    const seen = new Set<string>([start])
    const queue = [start]
    while (queue.length > 0) {
      const at = queue.pop()
      if (at == null) break
      for (const to of next.get(at) ?? []) {
        if (seen.has(to)) continue
        seen.add(to)
        queue.push(to)
      }
    }
    const keys = [...seen].sort()
    const place = keys[0] ?? start
    for (const key of keys) placeOf.set(key, place)
    members.set(place, keys)
  }
  return {
    of: (key) => placeOf.get(key) ?? key,
    keysOf: (key) => members.get(placeOf.get(key) ?? key) ?? [key],
  }
}

/** No answers: every key is its own place. */
export const NO_PLACES: Places = placesOf([])

/** The place an address as written is, or '' for a blank one: a blank is no address, and never matches a blank. */
export function placeOfAddress(address: string | null | undefined, places: Places = NO_PLACES): string {
  const key = normalizeAddressKey(address)
  return key ? places.of(key) : ''
}

const HOUSE = /^(\d+)([a-z]?)\s+(.+)$/

/**
 * How two cleaned keys stand in a list sorted by address: by the street and the town, then by the house number, so one
 * street's lots stand together and in the order they stand on the street. An address with no house number sorts by its
 * words.
 */
export function compareAddressKeys(a: string, b: string): number {
  const one = HOUSE.exec(a)
  const two = HOUSE.exec(b)
  const street = (one?.[3] ?? a).localeCompare(two?.[3] ?? b, 'en', { numeric: true })
  if (street !== 0) return street
  const house = Number(one?.[1] ?? -1) - Number(two?.[1] ?? -1)
  if (house !== 0) return house
  return (one?.[2] ?? '').localeCompare(two?.[2] ?? '', 'en') || a.localeCompare(b, 'en')
}

/** The rows of a list at one address. `place` and `address` are '' for the rows with no address. */
export type AddressGroup<T> = {
  /** The place's key: the same for every spelling that is this address. */
  place: string
  /** The address as most of these rows write it. A tie goes to the one read first. */
  address: string
  /** Every way these rows write it, the first one read first. */
  spellings: string[]
  /** The rows, in the order the list handed them in. */
  rows: T[]
}

/**
 * A list's rows under their addresses, the addresses in street order and the rows with no address last. `addressesOf`
 * hands back every address a row is at: one for a job, each allocated job's for a supply invoice, none for a paper
 * that names no place. A row at two addresses stands in both groups, and a row is never in one group twice.
 */
export function groupByAddress<T>(rows: ReadonlyArray<T>, addressesOf: (row: T) => ReadonlyArray<string | null | undefined>, places: Places = NO_PLACES): AddressGroup<T>[] {
  type Bucket = { place: string; written: Map<string, number>; order: string[]; rows: T[] }
  const buckets = new Map<string, Bucket>()
  const none: T[] = []
  for (const row of rows) {
    const here = new Set<string>()
    for (const raw of addressesOf(row)) {
      const address = oneSpace(raw)
      const place = placeOfAddress(address, places)
      if (!place) continue
      let b = buckets.get(place)
      if (!b) {
        b = { place, written: new Map(), order: [], rows: [] }
        buckets.set(place, b)
      }
      if (!b.written.has(address)) b.order.push(address)
      b.written.set(address, (b.written.get(address) ?? 0) + 1)
      if (here.has(place)) continue
      here.add(place)
      b.rows.push(row)
    }
    if (here.size === 0) none.push(row)
  }
  const groups: AddressGroup<T>[] = []
  for (const b of buckets.values()) {
    let address = b.order[0] ?? ''
    for (const spelling of b.order) if ((b.written.get(spelling) ?? 0) > (b.written.get(address) ?? 0)) address = spelling
    groups.push({ place: b.place, address, spellings: [...b.order], rows: b.rows })
  }
  // In the order a person reads them: by the address shown, not by the place's key, which may be another spelling's.
  groups.sort((a, b) => compareAddressKeys(normalizeAddressKey(a.address), normalizeAddressKey(b.address)) || a.place.localeCompare(b.place, 'en'))
  if (none.length > 0) groups.push({ place: '', address: '', spellings: [], rows: none })
  return groups
}

/** One row of a sorted list as a table draws it: the row, its group, and whether the group's band stands above it. */
export type AddressLine<T> = {
  row: T
  group: AddressGroup<T>
  /** True on a group's first row: the band is drawn before it. */
  first: boolean
  /** Unique in the list, also for a row that stands under two addresses. */
  id: string
}

/** The groups as one flat run of lines, for a list that draws a band and then its rows. */
export function addressLines<T>(groups: ReadonlyArray<AddressGroup<T>>): AddressLine<T>[] {
  const lines: AddressLine<T>[] = []
  groups.forEach((group, g) => {
    group.rows.forEach((row, r) => lines.push({ row, group, first: r === 0, id: `${g}:${r}` }))
  })
  return lines
}

/** A row as a list draws it, sorted or not: its key, and the band that stands above it when it opens a group. */
export type SortedLine<T> = { row: T; id: string; band: AddressGroup<T> | null }

/**
 * The lines a list draws. With no groups the rows stand as they came, each under its own id and with no band. Sorted,
 * each group's first row carries its band, and a row's id names its group too, since a row at two addresses is drawn
 * twice.
 */
export function sortedLines<T>(rows: ReadonlyArray<T>, idOf: (row: T) => string, groups: ReadonlyArray<AddressGroup<T>> | null): SortedLine<T>[] {
  if (!groups) return rows.map((row) => ({ row, id: idOf(row), band: null }))
  return addressLines(groups).map((line) => ({ row: line.row, id: `${line.group.place}|${idOf(line.row)}`, band: line.first ? line.group : null }))
}

/** A job or a bid a row hangs off, for a list whose rows keep no address of their own: a photo, a painted map, a sent copy. */
export type ThingRef = { kind: 'job' | 'bid'; id: string | null | undefined }

/** Each job's and each bid's address as written, by `job:<id>` or `bid:<id>`. A blank address is left out. */
export function addressesByThing(rows: ReadonlyArray<AddressRow>): Map<string, string> {
  const out = new Map<string, string>()
  for (const row of rows) {
    const address = oneSpace(row.address)
    if (address && row.id) out.set(`${row.kind}:${row.id}`, address)
  }
  return out
}

/** The addresses a row is at through the jobs and bids it hangs off. One it hangs off nothing, or off a thing with no address, is at none. */
export function thingAddresses(things: ReadonlyArray<ThingRef>, byThing: ReadonlyMap<string, string>): string[] {
  const out: string[] = []
  for (const t of things) {
    const address = t.id ? byThing.get(`${t.kind}:${t.id}`) : undefined
    if (address) out.push(address)
  }
  return out
}

/** A group as a list that draws its own bands takes it: a key, the band's words, and the rows. */
export type AddressBand<T> = { key: string; label: string; rows: T[] }

/** The groups as bands for a list that is not a table: the address, or **No address** for the last. */
export function addressBands<T>(groups: ReadonlyArray<AddressGroup<T>>): AddressBand<T>[] {
  return groups.map((g) => ({ key: g.place ? `at:${g.place}` : 'no-address', label: g.place ? g.address : BY_ADDRESS_WORDS.noAddress, rows: g.rows }))
}

/** The words of the sort and of its bands. */
export const BY_ADDRESS_WORDS = {
  sort: 'Sort',
  newest: 'Newest first',
  byAddress: 'By address',
  noAddress: 'No address',
} as const

/** `3 jobs`, `1 job`: a count of a list's own things. */
const counted = (n: number, noun: BatchNoun): string => `${n} ${pluralNoun(noun, n)}`

/**
 * A band's words: `118 Old Quarry Trl, Sampleton, TX` with `3 jobs` beside it, the address and the count marked as
 * values. The last band reads `No address` and says why its rows are there: `2 jobs name no address.`
 */
export function addressBandWords<T>(group: Pick<AddressGroup<T>, 'place' | 'address' | 'rows'>, noun: BatchNoun): { title: string; note: string } {
  const n = group.rows.length
  if (!group.place) return { title: BY_ADDRESS_WORDS.noAddress, note: `${val('count', counted(n, noun))} ${n === 1 ? 'names' : 'name'} no address.` }
  return { title: val('address', group.address), note: val('count', counted(n, noun)) }
}

/**
 * The line over a list sorted by address: `12 addresses.`, then `2 jobs with no address are last.` when there are
 * some, then `These are the newest 200 jobs.` when the list was cut at its cap, so nobody reads a group as every paper
 * at that address. '' for an empty list.
 */
export function byAddressSentence<T>(groups: ReadonlyArray<AddressGroup<T>>, noun: BatchNoun, cap?: { read: number; max: number } | null): string {
  const named = groups.filter((g) => g.place)
  const none = groups.find((g) => !g.place)?.rows.length ?? 0
  if (named.length === 0 && none === 0) return ''
  const parts: string[] = []
  if (named.length > 0) parts.push(`${val('count', counted(named.length, ['address', 'addresses']))}.`)
  if (none > 0) parts.push(named.length > 0 ? `${val('count', counted(none, noun))} with no address ${none === 1 ? 'is' : 'are'} last.` : `${val('count', counted(none, noun))} ${none === 1 ? 'names' : 'name'} no address.`)
  if (cap && cap.max > 0 && cap.read >= cap.max) parts.push(`These are the newest ${val('count', counted(cap.max, noun))}.`)
  return parts.join(' ')
}

/** What is at a picked address: every key that is the place, and every job and bid there. */
export type AddressScope = {
  /** The cleaned keys that are this place, the picked one first. */
  keys: string[]
  /** The address as the picked entry writes it, or as the busiest spelling on file does. */
  address: string
  /** Every way the place is written on file. */
  spellings: string[]
  /** The jobs and bids at the place, in the order read. A list is asked for its rows by these, never cut by its newest rows. */
  jobIds: string[]
  bidIds: string[]
  things: AddressThing[]
  /** The development, when every address of the place that has one has the same one: its papers cover this address. */
  development: { id: string; name: string } | null
}

/**
 * The scope of a pick: the address under `key` with every spelling answered Same place, and the jobs and bids on file
 * there. A key with nothing on file still has a scope, since a paper can name an address no job is at yet. Null for a
 * blank key.
 */
export function addressScope(list: ReadonlyArray<AddressOnFile>, key: string, answers: ReadonlyArray<PlaceAnswer> = []): AddressScope | null {
  const picked = oneSpace(key)
  if (!picked) return null
  const keys = [picked, ...placesOf(answers).keysOf(picked).filter((k) => k !== picked)]
  const byKey = new Map(list.map((e) => [e.key, e]))
  const entries = keys.flatMap((k) => byKey.get(k) ?? [])
  const used = (e: AddressOnFile) => e.jobs + e.bids
  let shown: AddressOnFile | null = byKey.get(picked) ?? null
  if (!shown) for (const e of entries) if (!shown || used(e) > used(shown)) shown = e
  const things = entries.flatMap((e) => e.things)
  const ids = (kind: 'job' | 'bid') => [...new Set(things.filter((t) => t.kind === kind).map((t) => t.id))]
  const developments = new Map<string, string>()
  for (const e of entries) if (e.developmentId && e.developmentName) developments.set(e.developmentId, e.developmentName)
  const only = developments.size === 1 ? [...developments.entries()][0] : undefined
  return {
    keys,
    address: shown?.address ?? picked,
    spellings: [...new Set(entries.flatMap((e) => e.spellings))],
    jobIds: ids('job'),
    bidIds: ids('bid'),
    things,
    development: only ? { id: only[0], name: only[1] } : null,
  }
}

/** How many ids one request asks a list for. A longer run is asked in turns, so no address is cut short. */
export const ADDRESS_IDS_A_READ = 40

/** A long list of ids as the runs a request can carry. */
export function idRuns(ids: ReadonlyArray<string>, size: number = ADDRESS_IDS_A_READ): string[][] {
  const step = Math.max(1, Math.floor(size))
  const runs: string[][] = []
  for (let at = 0; at < ids.length; at += step) runs.push(ids.slice(at, at + step))
  return runs
}
