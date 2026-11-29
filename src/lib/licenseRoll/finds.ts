/**
 * State roll finds (punch list #454). Pure: what a find a search turned up says on a person's sheet, which finds a
 * sheet draws, when one reads as stale, and what a Hiring card carries of them.
 *
 * A find is one fact about one license on the roll (`license_roll_finds`): an employer, a company's phone or email,
 * a business address or city, with the page it was read on. It is not a fact until a person here opens the source
 * and checks it, so the sheet draws it grey until then. Every phone found so far is a company's line, never a
 * person's own, and the words say so wherever a number shows.
 *
 * Each value in a sentence is marked with `val`, so the screen draws it apart from its words (`ValueSentence`).
 * `findKey` folds a value exactly as the database's `license_roll_find_key()` does.
 */
import { calendarYmdInAppTzFromIso, formatWorkDateYmdFriendly } from '../../utils/dateUtils'
import { val } from '../valuesInPlace'
import { classWords, phoneWords, type EveryoneRow } from './everyone'

export type FindKind = 'employer' | 'phone' | 'email' | 'place'
export type FindOwner = 'own_company' | 'employer'
export type FindSource = 'state_record' | 'permit' | 'company_site' | 'trade_directory' | 'profile' | 'listing' | 'review'
export type FindBasis = 'license_number' | 'same_person_across_classes' | 'city_employer'
export type FindVerdict = 'right' | 'wrong'

/** A row of `license_roll_finds`. */
export type FindRow = {
  id: string
  roll_id: string
  kind: FindKind
  value: string
  value_key: string
  owner_kind: FindOwner | null
  source_url: string
  source_kind: FindSource
  match_basis: FindBasis
  found_on: string
  found_by: string
  verdict: FindVerdict | null
  checked_by: string | null
  checked_by_name: string
  checked_at: string | null
}

/** The columns the sheet and Everyone select, in one place. */
export const FIND_COLUMNS = 'id, roll_id, kind, value, value_key, owner_kind, source_url, source_kind, match_basis, found_on, found_by, verdict, checked_by, checked_by_name, checked_at'

/** A row of `license_roll_no_contact`. */
export type NoContactRow = { id: string; source: string; license_class: string; license_number: string; name_key: string; shown_as: string; note: string; noted_by: string | null; noted_by_name: string; noted_at: string }

export const NO_CONTACT_COLUMNS = 'id, source, license_class, license_number, name_key, shown_as, note, noted_by, noted_by_name, noted_at'

// ── The key ──────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A value folded for matching, as `license_roll_find_key()` folds it: a phone is its ten digits with a leading 1
 * dropped, an email is lower case, anything else is lower case letters and digits with single spaces.
 */
export function findKey(kind: string, value: string): string {
  if (kind === 'phone') {
    const digits = value.replace(/[^0-9]/g, '')
    return digits.length >= 11 && digits.startsWith('1') ? digits.slice(1, 11) : digits.slice(0, 10)
  }
  if (kind === 'email') return value.trim().toLowerCase()
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** What makes two finds the same fact: the license, the kind and the folded value. The loader keeps one of them. */
export const findDedupeKey = (find: Pick<FindRow, 'roll_id' | 'kind' | 'value'>): string => `${find.roll_id}|${find.kind}|${findKey(find.kind, find.value)}`

// ── The state of a find ──────────────────────────────────────────────────────────────────────────────────────────

/** A find reads as stale this long after the later of the day it was found and the day it was checked. */
export const FIND_STALE_YEARS = 1

/** grey: nobody checked it. right: checked. wrong: set aside. stale: too old to rely on, checked or not. */
export type FindState = 'grey' | 'right' | 'wrong' | 'stale'

const yearLater = (ymd: string): string => `${String(Number(ymd.slice(0, 4)) + FIND_STALE_YEARS).padStart(4, '0')}${ymd.slice(4)}`

/** The day a find's clock started: the later of the day found and the day checked, in the company's zone. */
export function findClockDay(find: Pick<FindRow, 'found_on' | 'checked_at'>): string {
  const checked = find.checked_at ? calendarYmdInAppTzFromIso(find.checked_at) : ''
  return checked > find.found_on ? checked : find.found_on
}

export function findState(find: Pick<FindRow, 'verdict' | 'found_on' | 'checked_at'>, today: string): FindState {
  if (find.verdict === 'wrong') return 'wrong'
  if (today > yearLater(findClockDay(find))) return 'stale'
  return find.verdict === 'right' ? 'right' : 'grey'
}

/** A find a person may rely on: checked, right, and not stale. Only these reach a Hiring card. */
export const findStands = (find: Pick<FindRow, 'verdict' | 'found_on' | 'checked_at'>, today: string): boolean => findState(find, today) === 'right'

// ── The words ────────────────────────────────────────────────────────────────────────────────────────────────────

const KIND_LABELS: Record<FindKind, string> = { employer: 'Employer', phone: 'Phone', email: 'Email', place: 'Place' }
/** The label on the left of a find's line. */
export const findKindLabel = (kind: FindKind): string => KIND_LABELS[kind]

/** The value as a person reads it: a ten-digit phone with its brackets, anything else as found. */
export const findValueWords = (find: Pick<FindRow, 'kind' | 'value'>): string => (find.kind === 'phone' ? phoneWords(findKey('phone', find.value)) || find.value.trim() : find.value.trim())

const OWNER_CHIPS: Record<FindOwner, string> = { employer: 'Company line', own_company: 'Own company' }
/** The chip beside a phone or an email: whose line it is. Null on an employer or a place. */
export const findOwnerChip = (find: Pick<FindRow, 'owner_kind'>): string | null => (find.owner_kind ? OWNER_CHIPS[find.owner_kind] : null)

const SOURCE_WORDS: Record<FindSource, string> = {
  state_record: 'A state record',
  permit: 'A city permit',
  company_site: 'The company’s own site',
  trade_directory: 'A trade directory',
  profile: 'A professional profile',
  listing: 'A business listing',
  review: 'A review',
}
/** The words of the link to a find's source: its kind, never the address. */
export const findSourceWords = (kind: FindSource): string => SOURCE_WORDS[kind] ?? 'A public page'

const BASIS_WORDS: Record<FindBasis, string> = {
  license_number: 'Matched by license number',
  same_person_across_classes: 'Matched as the same person on another license',
  city_employer: 'Matched by city and employer',
}
/** How the person was matched, and the day found: *Matched by city and employer, found Sun, Nov 29, 2026*. */
export function findBasisSentence(find: Pick<FindRow, 'match_basis' | 'found_on'>): string {
  return `${BASIS_WORDS[find.match_basis] ?? 'Matched'}, found ${val('day', formatWorkDateYmdFriendly(find.found_on))}`
}

/** A source link is drawn as a link only when it is a web address. */
export const findSourceHref = (find: Pick<FindRow, 'source_url'>): string | null => (/^https?:\/\//i.test(find.source_url.trim()) ? find.source_url.trim() : null)

/** Where a find stands, in words: not checked, checked by whom and when, or stale. */
export function findStateSentence(find: Pick<FindRow, 'verdict' | 'found_on' | 'checked_at' | 'checked_by_name'>, today: string): string {
  const state = findState(find, today)
  const who = find.checked_by_name.trim() || 'Someone here'
  const day = find.checked_at ? formatWorkDateYmdFriendly(calendarYmdInAppTzFromIso(find.checked_at)) : ''
  if (state === 'wrong') return `Set aside as not right by ${val('who', who)} on ${val('day', day)}`
  if (state === 'right') return `Checked by ${val('who', who)} on ${val('day', day)}`
  if (state === 'stale') return find.verdict === 'right' ? 'Checked over a year ago. Check it again.' : 'Found over a year ago. Check it again.'
  return 'Not checked'
}

/**
 * Who a phone or an email reaches, said under the line. An employer's line reaches the company before the person,
 * which is the State roll's open question for a lawyer. Null on an employer or a place.
 */
export function findReachWords(find: Pick<FindRow, 'kind' | 'owner_kind'>, first: string): string | null {
  if (find.kind !== 'phone' && find.kind !== 'email') return null
  const what = find.kind === 'phone' ? 'This number' : 'This address'
  if (find.owner_kind === 'own_company') return `${what} is their own company’s, not a personal one.`
  return `${what} reaches the company first, not ${first.trim() || 'the person'}.`
}

export const FIND_PRESSES = { right: 'Mark checked', wrong: 'Not right', undo: 'Undo' } as const

// ── A person's finds ─────────────────────────────────────────────────────────────────────────────────────────────

/** A find as the sheet draws it. `onAnotherLicense` names the rank when it sits on another license of theirs. */
export type SheetFind = FindRow & { state: FindState; onAnotherLicense: string | null }

const KIND_ORDER: FindKind[] = ['employer', 'phone', 'email', 'place']

/**
 * The finds a sheet draws for one license. A find on this row is this person's. A find on another row under the same
 * name and ZIP is most likely them at another rank, so it shows, marked with that license. The same fact on two of
 * their licenses shows once, this license's first. `shown` are the lines; `aside` are the ones set aside as wrong.
 */
export function sheetFinds(
  row: Pick<EveryoneRow, 'id'>,
  finds: readonly FindRow[],
  /** Their other rows on the roll, by id, for the words *on their master license*. */
  otherRows: readonly Pick<EveryoneRow, 'id' | 'license_class'>[],
  today: string,
): { shown: SheetFind[]; aside: SheetFind[]; checked: number } {
  const classOf = new Map(otherRows.map((r) => [r.id, r.license_class]))
  const ordered = [...finds].sort((a, b) => Number(b.roll_id === row.id) - Number(a.roll_id === row.id) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const seen = new Set<string>()
  const all: SheetFind[] = []
  for (const f of ordered) {
    const onThis = f.roll_id === row.id
    if (!onThis && !classOf.has(f.roll_id)) continue
    const fact = `${f.kind}|${f.value_key || findKey(f.kind, f.value)}`
    if (seen.has(fact)) continue
    seen.add(fact)
    all.push({ ...f, state: findState(f, today), onAnotherLicense: onThis ? null : classWords(classOf.get(f.roll_id) ?? '').toLowerCase() })
  }
  const byKind = (a: SheetFind, b: SheetFind) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || (a.found_on < b.found_on ? 1 : a.found_on > b.found_on ? -1 : 0)
  const shown = all.filter((f) => f.state !== 'wrong').sort(byKind)
  return { shown, aside: all.filter((f) => f.state === 'wrong').sort(byKind), checked: shown.filter((f) => f.state === 'right').length }
}

/** The line over a person's finds: *3 finds, 1 checked.* Marked, so the counts draw as values. */
export function findsHeadSentence(shown: number, checked: number): string {
  return `${val('count', String(shown))} ${shown === 1 ? 'find' : 'finds'}, ${val('count', String(checked))} checked. A find is grey until someone here opens its source and checks it.`
}

/** How many finds each roll row carries, and how many are checked, for Everyone's tag. Wrong ones do not count. */
export function findCounts(finds: readonly Pick<FindRow, 'roll_id' | 'verdict'>[]): Map<string, { total: number; checked: number }> {
  const counts = new Map<string, { total: number; checked: number }>()
  for (const f of finds) {
    if (f.verdict === 'wrong') continue
    const c = counts.get(f.roll_id) ?? { total: 0, checked: 0 }
    c.total += 1
    if (f.verdict === 'right') c.checked += 1
    counts.set(f.roll_id, c)
  }
  return counts
}

/** Everyone's tag on a row: *3 finds · 1 checked*, *1 find · none checked*. Null when the row has none. */
export function findsTagWords(count: { total: number; checked: number } | undefined): string | null {
  if (!count || count.total === 0) return null
  return `${count.total} ${count.total === 1 ? 'find' : 'finds'} · ${count.checked === 0 ? 'none' : count.checked} checked`
}

// ── What a Hiring card carries ───────────────────────────────────────────────────────────────────────────────────

/**
 * The sentences Add to Screen adds to a card's notes: one for each find that stands, with whose line it is and the
 * source. A company's line is said to be the company's, and is never the card's phone.
 */
export function findNoteLines(finds: readonly FindRow[], today: string): string[] {
  return [...finds]
    .filter((f) => findStands(f, today))
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || (a.id < b.id ? -1 : 1))
    .map((f) => {
      const who = f.checked_by_name.trim() || 'someone here'
      const day = f.checked_at ? formatWorkDateYmdFriendly(calendarYmdInAppTzFromIso(f.checked_at)) : ''
      const whose = f.owner_kind === 'own_company' ? ' (their own company’s, not a personal one)' : f.owner_kind === 'employer' ? ' (the company’s line, which reaches the employer first)' : ''
      return `Found by a search and checked by ${who} on ${day}: ${findKindLabel(f.kind).toLowerCase()} ${findValueWords(f)}${whose}. Source: ${f.source_url.trim()}`
    })
}

// ── Do not contact ───────────────────────────────────────────────────────────────────────────────────────────────

/** The mark on this person, by their number or by name and ZIP. Null when there is none. */
export function noContactFor(row: Pick<EveryoneRow, 'source' | 'license_number' | 'name_key'>, marks: readonly NoContactRow[]): NoContactRow | null {
  const number = row.license_number.trim().toUpperCase()
  return (
    marks.find((m) => m.source === row.source && m.license_number.trim().toUpperCase() === number) ??
    marks.find((m) => row.name_key !== '' && m.name_key === row.name_key) ??
    null
  )
}

/** Under the red line: *Marked by Marcy on Thu, Nov 12, 2026: asked us by phone.* */
export function noContactSentence(mark: Pick<NoContactRow, 'noted_by_name' | 'noted_at' | 'note'>): string {
  const day = formatWorkDateYmdFriendly(calendarYmdInAppTzFromIso(mark.noted_at))
  return `Marked by ${val('who', mark.noted_by_name.trim() || 'someone here')} on ${val('day', day)}: ${mark.note.trim()}`
}

/** What a marked person's sheet says in place of their finds. */
export function noContactFindsSentence(count: number): string {
  if (count === 0) return 'Nothing is shown here while this person is marked do not contact.'
  return `${val('count', String(count))} ${count === 1 ? 'find is' : 'finds are'} kept and not shown, because this person is marked do not contact.`
}

export const NO_CONTACT_NOTE_MAX = 500

/** The note a mark needs: why, in a few words. */
export function noContactDraft(text: string): { ok: true; note: string } | { ok: false; why: string } {
  const note = text.trim()
  if (!note) return { ok: false, why: 'Say why, in a few words: how they asked, or who said so.' }
  if (note.length > NO_CONTACT_NOTE_MAX) return { ok: false, why: `Keep the note under ${NO_CONTACT_NOTE_MAX} characters.` }
  return { ok: true, note }
}

/** The ask before a person is marked. The press names the act. */
export function noContactAsk(name: string): { title: string; message: string; confirmLabel: string } {
  return {
    title: `Mark ${name} do not contact?`,
    message: 'They stay on the roll. Their finds are hidden, and nobody adds them to Screen. Only a master or a dev can lift the mark.',
    confirmLabel: 'Mark do not contact',
  }
}
