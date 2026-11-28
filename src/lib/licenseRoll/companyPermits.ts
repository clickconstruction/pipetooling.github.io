/**
 * State roll, the person's sheet: the plumbing permits we hold under a responsible master's company (punch list
 * #411, step three of `to-dos/state-roll-contacts/`). The pure half: the keys a company's permits are looked for
 * under, what the reads fold into, and the lines the sheet draws. The reads are `everyoneIo.ts`.
 *
 * No permit feed carries a state license number, so the tie is the company's name alone, keyed the way the permit
 * ledger keys a name (`nameKey`, the twin of `research_name_key`). A name tie is a match to check, never a fact,
 * and the sheet says so. Only a responsible master's row has a company: the state names no employer for anyone else,
 * and a person's own name on a permit is too weak a tie to draw.
 *
 * Nothing here looks anyone up. It reads permits the city feeds already brought in, and Austin's feed is the only
 * one that lists a phone.
 */
import { nameKey } from '../../../supabase/functions/_shared/permitLookup'
import { formatWorkDateYmdFriendly } from '../../utils/dateUtils'
import { val } from '../valuesInPlace'
import { phoneWords } from './everyone'

/** A key shorter than this ties too many names: *ABC* and *A B C Plumbing Co* would meet. */
export const COMPANY_KEY_MIN = 4

/** The most phones a sheet draws. A company with more is a permit service's shared lines. */
export const COMPANY_PHONES_SHOWN = 3

/**
 * The keys a company's permits are looked for under. The whole name, and for *PAT SAMPLE DBA SAMPLE SERVICES* each
 * side of the DBA too, since a city writes the trading name alone. A key under `COMPANY_KEY_MIN` letters is dropped.
 */
export function companyPermitKeys(company: string): string[] {
  const whole = company.trim()
  if (!whole) return []
  const sides = whole.split(/\s+d\s*\/?\s*b\s*\/?\s*a\s+/i)
  const names = sides.length > 1 ? [whole.replace(/\s+d\s*\/?\s*b\s*\/?\s*a\s+/gi, ' '), ...sides] : [whole]
  const keys = names.map((n) => nameKey(n)).filter((k): k is string => k != null && k.length >= COMPANY_KEY_MIN)
  return [...new Set(keys)]
}

/** One city's plumbing permits under the company: how many, and the newest one's day. */
export type CityPermits = { city: string; count: number; newest: string | null }

/** What the permits we hold say about a company. A city with none is left out. */
export type CompanyPermits = { cities: CityPermits[]; phones: string[] }

/**
 * What the sheet has to draw.
 * - `none`: the row has no company, or its name keys to nothing. Nothing is drawn.
 * - `closed`: the reader may not open Permits. Nothing is drawn, since an empty read would say *no permits* falsely.
 * - `read`: the permits, which may be none at all.
 * - `failed`: the read failed, with its reason.
 */
export type CompanyPermitsRead = { kind: 'none' } | { kind: 'closed' } | { kind: 'read'; permits: CompanyPermits } | { kind: 'failed'; why: string }

/** A permit's day: the day it was issued, else the day it was applied for. */
export const permitDay = (row: { issued_on: string | null; submitted_on: string | null }): string | null => row.issued_on ?? row.submitted_on

/** The reads folded: the cities that hold a permit, most first, and the phones in the order met, each once. */
export function foldCompanyPermits(cities: readonly CityPermits[], phoneRows: readonly { contact_phone: string | null }[]): CompanyPermits {
  const held = cities.filter((c) => c.count > 0).sort((a, b) => b.count - a.count || a.city.localeCompare(b.city))
  const phones: string[] = []
  for (const r of phoneRows) {
    const p = (r.contact_phone ?? '').trim()
    if (p && !phones.includes(p)) phones.push(p)
  }
  return { cities: held, phones }
}

export const companyPermitTotal = (permits: CompanyPermits): number => permits.cities.reduce((n, c) => n + c.count, 0)

/**
 * The lines the sheet draws, each a value. With no permit there is one line that says so. A phone that is the one
 * the state lists says it, since two sources agreeing is worth knowing. Past `COMPANY_PHONES_SHOWN` phones the line
 * counts the rest.
 */
export function companyPermitLines(permits: CompanyPermits, statePhone: string): { label: string; text: string }[] {
  if (companyPermitTotal(permits) === 0) return [{ label: 'Plumbing permits', text: 'No permit we hold names this company' }]
  const lines = [{ label: 'Plumbing permits', text: permits.cities.map((c) => `${val('count', c.count.toLocaleString('en-US'))} in ${val('city', c.city)}`).join(', ') }]
  const days = permits.cities.map((c) => c.newest).filter((d): d is string => d != null).sort()
  const newest = days[days.length - 1]
  if (newest) lines.push({ label: 'Newest', text: val('day', formatWorkDateYmdFriendly(newest)) })
  if (permits.phones.length > 0) {
    const shown = permits.phones.slice(0, COMPANY_PHONES_SHOWN)
    const more = permits.phones.length - shown.length
    const same = permits.phones.length === 1 && statePhone.trim() !== '' && permits.phones[0] === statePhone.trim()
    const words = shown.map((p) => val('phone', phoneWords(p))).join(', ')
    const tail = same ? ', the same number the state lists' : more > 0 ? `, and ${val('count', String(more))} more` : ''
    lines.push({ label: permits.phones.length === 1 ? 'Phone on a permit' : 'Phones on permits', text: `${words}${tail}` })
  }
  return lines
}
