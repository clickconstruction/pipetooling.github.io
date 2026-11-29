/**
 * A signer's details, offered to our records (punch list #452).
 *
 * A signed form holds what an outside signer wrote about themselves: an address, a phone, a title. The paper was sent
 * to a record, so there is no guess about whose they are. This kernel sets each answer beside what that record holds
 * and says one of four things:
 *
 *  - **new**: we had nothing. Ready to add.
 *  - **same**: nothing to do.
 *  - **differs**: held until someone picks ours or theirs.
 *  - **stays on the paper**: the record has no place for it, or it is a name we do not change.
 *
 * Nothing reaches a record by itself. The office presses once for what is new, and picks on each line that differs.
 * A number kept hidden never reaches here: it is not in the stored answers at all.
 *
 * Pure: no React, no supabase. The reads and the writes are `formOfferIo.ts`; the card is `PaperDetailsOffer.tsx`.
 */
import { batchWords, type BatchWords } from '../batchWords'
import { partyOf, type FormSchema, type FormValues } from './formSchema'
import { composeAddress, detailOf, formatPhone, splitAddress, type FormDetail } from './formDetails'
import { onlyDigits } from './formSchema'

// ── The record a paper was sent to ────────────────────────────────────────────────────────────────────────────────────

export type OfferBusinessTable = 'customers' | 'supply_houses' | 'gc_companies'
export type OfferPersonTable = 'customer_contact_persons' | 'supply_house_contacts' | 'gc_company_people'

/** A company on file. `undefined` for a thing its table has no column for; `null` for a column that is empty. */
export type OfferBusiness = { table: OfferBusinessTable; id: string; name: string; address: string | null; phone: string | null | undefined; email: string | null | undefined }
/**
 * A person on file at that company. Only a trade company's person has a title on file: a supply house rep's role is
 * one of three jobs the app routes mail by, and a customer's person has none.
 */
export type OfferPerson = { table: OfferPersonTable; id: string; name: string; email: string | null; phone: string | null | undefined; title: string | null | undefined }
export type OfferParty = { business: OfferBusiness | null; person: OfferPerson | null }

/** What the company is called on the card's chip. */
export function offerBusinessTag(table: OfferBusinessTable): string {
  return table === 'customers' ? 'Customer' : table === 'supply_houses' ? 'Supply house' : 'Trade company'
}

// ── One answer beside what we have ────────────────────────────────────────────────────────────────────────────────────

export type OfferVerdict = 'new' | 'same' | 'differs' | 'stays'

/** Where an answer would be written: one column of one row. */
export type OfferWrite = { table: OfferBusinessTable | OfferPersonTable; id: string; column: string; value: string }

export type OfferRow = {
  /** The detail, which is the row's key: one line a detail. */
  key: FormDetail
  label: string
  theirs: string
  /** What the record holds, or null for nothing or no place. */
  ours: string | null
  verdict: OfferVerdict
  /** Why it stays on the paper. */
  why: string | null
  /** The write for a line that is new or differs. */
  write: OfferWrite | null
}

function words(s: string | null | undefined): string {
  return (s ?? '').replace(/\s+/g, ' ').trim()
}

/** Two spellings of one thing: capitals, spacing and punctuation set aside. */
function sameWords(a: string, b: string): boolean {
  const n = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  return n(a) === n(b)
}

function samePhone(a: string, b: string): boolean {
  const n = (s: string) => onlyDigits(s).slice(-10)
  return n(a) !== '' && n(a) === n(b)
}

function sameFor(detail: FormDetail, a: string, b: string): boolean {
  if (detail === 'phone') return samePhone(a, b)
  if (detail === 'email') return a.trim().toLowerCase() === b.trim().toLowerCase()
  return sameWords(a, b)
}

/** What a detail is called on the card. A person's lines carry the person's name. */
function labelFor(detail: FormDetail, person: OfferPerson | null, onPerson: boolean): string {
  const of = onPerson && person ? ` of ${person.name}` : ''
  switch (detail) {
    case 'address':
      return 'Mailing address'
    case 'phone':
      return `Phone${of}`
    case 'email':
      return `Email${of}`
    case 'title':
      return `Title${of}`
    case 'legal_name':
      return 'Legal name'
    case 'company':
      return 'Company'
    case 'signer_name':
      return 'Who signed'
    default:
      return detail
  }
}

type Place = { ours: string | null; write: Omit<OfferWrite, 'value'> } | { stays: string; ours: string | null }

/** Where a detail lives on the party's records, or why it has no place there. */
function placeFor(detail: FormDetail, party: OfferParty): { place: Place; onPerson: boolean } {
  const { business, person } = party
  const stays = (why: string, ours: string | null = null, onPerson = false) => ({ place: { stays: why, ours }, onPerson })
  switch (detail) {
    case 'address':
      if (business) return { place: { ours: business.address, write: { table: business.table, id: business.id, column: 'address' } }, onPerson: false }
      return stays('No company is on file to keep it with.')
    case 'phone':
      if (business && business.phone !== undefined) return { place: { ours: business.phone, write: { table: business.table, id: business.id, column: 'phone' } }, onPerson: false }
      if (person && person.phone !== undefined) return { place: { ours: person.phone, write: { table: person.table, id: person.id, column: 'phone' } }, onPerson: true }
      return stays(business ? 'This record keeps no phone, and no person is on file to keep it with.' : 'No one is on file to keep it with.')
    case 'email':
      if (person) return { place: { ours: person.email, write: { table: person.table, id: person.id, column: 'email' } }, onPerson: true }
      if (business && business.email !== undefined) return { place: { ours: business.email, write: { table: business.table, id: business.id, column: 'email' } }, onPerson: false }
      return stays('No person is on file to keep it with.')
    case 'title':
      if (person && person.title !== undefined) return { place: { ours: person.title, write: { table: person.table, id: person.id, column: 'role' } }, onPerson: true }
      return stays(person ? 'This kind of record keeps no title for a person.' : 'No person is on file to keep it with.', null, Boolean(person))
    case 'legal_name':
      return stays('Our name for them does not change.', business?.name ?? null)
    case 'company':
      return stays('Our name for them does not change.', business?.name ?? null)
    case 'signer_name':
      return stays('We do not rename a person from a paper.', person?.name ?? null)
    default:
      return stays('We do not keep it.')
  }
}

const ORDER: ReadonlyArray<FormDetail> = ['address', 'phone', 'email', 'title', 'legal_name', 'company', 'signer_name']

/**
 * The card's lines: one a detail the signer answered, in a fixed order. With two boxes about one detail the first
 * answered wins. A name that reads the same as ours is *same*; one that differs stays on the paper.
 */
export function offerRows(schema: FormSchema, values: FormValues | null | undefined, party: OfferParty): OfferRow[] {
  const answered = new Map<FormDetail, string>()
  for (const b of [...schema.boxes].sort((a, c) => a.order - c.order)) {
    const detail = detailOf(b)
    if (!detail || partyOf(b) !== 'signer' || b.sensitive || answered.has(detail)) continue
    const v = values?.[b.key]
    if (typeof v === 'string' && v.trim()) answered.set(detail, words(v))
  }
  const rows: OfferRow[] = []
  for (const detail of ORDER) {
    const raw = answered.get(detail)
    if (!raw) continue
    const theirs = detail === 'phone' ? formatPhone(raw) : detail === 'address' ? composeAddress(splitAddress(raw)) || raw : raw
    const { place, onPerson } = placeFor(detail, party)
    const ours = words(place.ours) || null
    const label = labelFor(detail, party.person, onPerson)
    if ('stays' in place) {
      const same = ours != null && sameFor(detail, theirs, ours)
      rows.push({ key: detail, label, theirs, ours, verdict: same ? 'same' : 'stays', why: same ? null : place.stays, write: null })
      continue
    }
    const verdict: OfferVerdict = ours == null ? 'new' : sameFor(detail, theirs, ours) ? 'same' : 'differs'
    rows.push({ key: detail, label, theirs, ours, verdict, why: null, write: verdict === 'same' ? null : { ...place.write, value: theirs } })
  }
  return rows
}

/** The chip's word for a verdict. */
export function offerVerdictWords(verdict: OfferVerdict): string {
  return verdict === 'new' ? 'new' : verdict === 'same' ? 'same' : verdict === 'differs' ? 'differs' : 'stays on the paper'
}

// ── The press ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** What the office picked on a line that differs. A line with no pick is held. */
export type OfferPick = 'ours' | 'theirs'

/** What one press writes: every new line, and every line that differs where the office picked theirs. */
export function offerWrites(rows: ReadonlyArray<OfferRow>, picks: Readonly<Partial<Record<FormDetail, OfferPick>>>): OfferWrite[] {
  const out: OfferWrite[] = []
  for (const r of rows) {
    if (!r.write) continue
    if (r.verdict === 'new' || (r.verdict === 'differs' && picks[r.key] === 'theirs')) out.push(r.write)
  }
  return out
}

/** The lines that differ and have no pick yet. */
export function offerHeld(rows: ReadonlyArray<OfferRow>, picks: Readonly<Partial<Record<FormDetail, OfferPick>>>): OfferRow[] {
  return rows.filter((r) => r.verdict === 'differs' && !picks[r.key])
}

/** The press and its foot, in the app's batch shape: *Add 2 details · 1 differs ▸*. */
export function offerPress(rows: ReadonlyArray<OfferRow>, picks: Readonly<Partial<Record<FormDetail, OfferPick>>>): BatchWords {
  return batchWords({ verb: 'Add', ready: offerWrites(rows, picks).length, held: offerHeld(rows, picks).length, heldWhy: { one: 'differs', many: 'differ' }, noun: 'detail' })
}

/** The line beside the press while a line that differs has no pick: what holds it and the two presses that settle it. */
export function offerHeldWords(held: number): string {
  if (held <= 0) return ''
  return held === 1 ? '1 differs from ours. Press Keep ours or Use theirs on it.' : `${held} differ from ours. Press Keep ours or Use theirs on each.`
}

/** What the card says in place of a press when every line is the same or stays on the paper. */
export const OFFER_NOTHING_NEW = 'Nothing new to add. Our record already has it, or it stays on the paper.'

/** Whether the card has anything to say: an answered detail. A form that asked for none draws no card. */
export function hasOffer(rows: ReadonlyArray<OfferRow>): boolean {
  return rows.length > 0
}

/** The card's lead: whose record the lines are for. */
export function offerLead(party: OfferParty): string {
  if (party.business) return `This paper was sent to ${party.business.name}, so that is the record. Nothing below is saved until you press.`
  if (party.person) return `This paper was sent to ${party.person.name}. Nothing below is saved until you press.`
  return 'They are on no list yet. Add them to a list, and their details can be kept there.'
}
