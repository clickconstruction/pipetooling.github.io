/**
 * What a box means (punch list #452): the signer's own details on a form.
 *
 * A form's box has a type, text or digits or a tick. A **detail** says what the answer is about: the legal name of the
 * signer's company, their title, a mailing address, a phone. The type decides how it is filled and drawn. The detail
 * decides how it is asked, what the office can fill in ahead from what it already knows, and where the answer is
 * offered afterwards.
 *
 * A detail rides on the box as one more property. The schema kernel (`formSchema.ts`) and the functions that run it
 * read the properties they know and carry the rest, so a box with a detail validates, fills and files as the text box
 * it is. Pure: no React, no supabase. The rail that places these boxes is `formKinds.ts`.
 */
import { isFilled, onlyDigits, partyOf, type FormBox, type FormParty, type FormSchema, type FormValues } from './formSchema'

// ── The details ───────────────────────────────────────────────────────────────────────────────────────────────────────

export const FORM_DETAILS = ['legal_name', 'company', 'signer_name', 'title', 'address', 'phone', 'email', 'number', 'initials'] as const
export type FormDetail = (typeof FORM_DETAILS)[number]

/** `known` fills the box ahead from what the office knows of the party. `none` leaves it for the signer. */
export type FormAhead = 'known' | 'none'

/** A box as the studio writes it: the schema's box, with what it means. */
export type DetailBox = FormBox & { detail?: FormDetail; ahead?: FormAhead }

/** The detail a box carries, or null for a plain box. A word this kernel does not know reads as none. */
export function detailOf(box: FormBox): FormDetail | null {
  const d = (box as DetailBox).detail
  return typeof d === 'string' && (FORM_DETAILS as ReadonlyArray<string>).includes(d) ? (d as FormDetail) : null
}

/** A detail that is never filled in ahead, whatever the box says: we do not keep it, or it is theirs to write. */
function neverAhead(detail: FormDetail): boolean {
  return detail === 'number' || detail === 'initials'
}

/** Whether the office fills this box in ahead. A sensitive box never is. */
export function aheadOf(box: FormBox): FormAhead {
  const detail = detailOf(box)
  if (!detail || box.sensitive || box.type !== 'text' || neverAhead(detail)) return 'none'
  return (box as DetailBox).ahead === 'none' ? 'none' : 'known'
}

/** The patch that sets or clears a box's detail, in the shape `updateBox` takes. */
export function detailPatch(detail: FormDetail | null, ahead?: FormAhead): Partial<FormBox> {
  const patch: Partial<DetailBox> = { detail: detail ?? undefined, ahead: detail && ahead === 'none' ? 'none' : undefined }
  return patch
}

/** The name of a detail, as the studio and the record say it. */
export function detailName(detail: FormDetail): string {
  switch (detail) {
    case 'legal_name':
      return 'Legal name'
    case 'company':
      return 'Company'
    case 'signer_name':
      return 'Their name'
    case 'title':
      return 'Title'
    case 'address':
      return 'Mailing address'
    case 'phone':
      return 'Phone'
    case 'email':
      return 'Email'
    case 'number':
      return 'Number'
    case 'initials':
      return 'Initials'
  }
}

// ── A mailing address, asked as one block and kept as one line ────────────────────────────────────────────────────────

export type AddressParts = { street: string; suite: string; city: string; state: string; zip: string; country: string }

export const HOME_COUNTRY = 'United States'

export const EMPTY_ADDRESS: AddressParts = { street: '', suite: '', city: '', state: '', zip: '', country: HOME_COUNTRY }

function isHome(country: string): boolean {
  const c = country.trim().toLowerCase().replace(/\./g, '')
  return c === '' || c === 'united states' || c === 'united states of america' || c === 'usa' || c === 'us'
}

/** No part holds a comma or a line break once kept, so the line reads back the way it was written. */
function part(s: string): string {
  return s.replace(/[,\n\r]+/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Whether nothing was typed. The country alone does not count: it starts filled. */
export function addressIsEmpty(parts: AddressParts): boolean {
  return !part(parts.street) && !part(parts.suite) && !part(parts.city) && !part(parts.state) && !part(parts.zip)
}

/**
 * The block as one line, the way our records keep an address: `410 Quarry Road, Suite 2, Cedar Bend, TX 70012`. The
 * country is written only when it is not the home country. An empty block is an empty line.
 */
export function composeAddress(parts: AddressParts): string {
  if (addressIsEmpty(parts)) return ''
  const region = [part(parts.state), part(parts.zip)].filter(Boolean).join(' ')
  const country = isHome(parts.country) ? '' : part(parts.country)
  return [part(parts.street), part(parts.suite), part(parts.city), region, country].filter(Boolean).join(', ')
}

const STATE_ZIP = /^([A-Za-z]{2})\.?\s+(\d{5}(?:-\d{4})?)$/

/**
 * A one-line address back into its block. It reads what `composeAddress` wrote, and the usual shape of an address on
 * a record. A line it cannot read goes whole into the street, so nothing is lost and the signer sets it right.
 */
export function splitAddress(line: string | null | undefined): AddressParts {
  const pieces = (line ?? '')
    .split(/[,\n\r]+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  if (pieces.length === 0) return { ...EMPTY_ADDRESS }
  const at = pieces.findIndex((p) => STATE_ZIP.test(p))
  if (at >= 2) {
    const m = STATE_ZIP.exec(pieces[at]!)!
    return {
      street: pieces[0]!,
      suite: pieces.slice(1, at - 1).join(' '),
      city: pieces[at - 1]!,
      state: m[1]!.toUpperCase(),
      zip: m[2]!,
      country: pieces.slice(at + 1).join(' ') || HOME_COUNTRY,
    }
  }
  // Another country, as composeAddress writes it: street, [suite], city, [region and post code], country. The region
  // and the post code come back together in the state line, which writes the same line again.
  const last = pieces[pieces.length - 1]!
  if (pieces.length >= 3 && !/\d/.test(last) && !isHome(last)) {
    const mid = pieces.slice(1, -1)
    if (mid.length === 1) return { street: pieces[0]!, suite: '', city: mid[0]!, state: '', zip: '', country: last }
    return { street: pieces[0]!, suite: mid.slice(0, -2).join(' '), city: mid[mid.length - 2]!, state: mid[mid.length - 1]!, zip: '', country: last }
  }
  return { ...EMPTY_ADDRESS, street: pieces.join(', ') }
}

export type DetailLang = 'en' | 'es'

const WORDS = {
  en: {
    street: 'Add the street.',
    city: 'Add the city.',
    state: 'Add the state.',
    zip: 'Add the ZIP, five digits.',
    country: 'Add the country.',
    email: 'Check the email address. It needs an @ and a dot.',
    phone: 'Type the whole phone number, area code first.',
    initials: 'Type your initials, two to four letters.',
  },
  es: {
    street: 'Agregue la calle.',
    city: 'Agregue la ciudad.',
    state: 'Agregue el estado.',
    zip: 'Agregue el código postal, cinco dígitos.',
    country: 'Agregue el país.',
    email: 'Revise el correo. Necesita una @ y un punto.',
    phone: 'Escriba el número completo, con el código de área primero.',
    initials: 'Escriba sus iniciales, de dos a cuatro letras.',
  },
} as const

/**
 * What is still wrong with an address block, in the signer's words, or null. An empty block is fine unless it must be
 * filled. A block they started must be whole: a street and a city, and at home a state and a ZIP.
 */
export function addressProblem(parts: AddressParts, required: boolean, lang: DetailLang = 'en'): string | null {
  const w = WORDS[lang]
  if (addressIsEmpty(parts) && !required) return null
  if (!part(parts.street)) return w.street
  if (!part(parts.city)) return w.city
  if (isHome(parts.country)) {
    if (!part(parts.state)) return w.state
    if (!/^\d{5}(-?\d{4})?$/.test(part(parts.zip))) return w.zip
  } else if (!part(parts.country)) return w.country
  return null
}

// ── A phone and an email ──────────────────────────────────────────────────────────────────────────────────────────────

/** Ten digits read as a phone at home: `(512) 555-0142`. Anything else is kept as it was typed. */
export function formatPhone(raw: string | null | undefined): string {
  const typed = (raw ?? '').trim()
  let d = onlyDigits(typed)
  if (d.length === 11 && d.startsWith('1') && !typed.startsWith('+')) d = d.slice(1)
  if (d.length === 10 && !typed.startsWith('+')) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`
  return typed
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/**
 * What is wrong with one answer, by what the box means, or null. It checks the shape of what was typed and never
 * whether it is empty: `validateFormValues` says what must be filled.
 */
export function detailProblem(box: FormBox, value: string | boolean | undefined, lang: DetailLang = 'en'): string | null {
  const detail = detailOf(box)
  if (!detail || typeof value !== 'string' || !value.trim()) return null
  const w = WORDS[lang]
  if (detail === 'email') return EMAIL.test(value.trim()) ? null : w.email
  if (detail === 'phone') {
    const n = onlyDigits(value).length
    return n >= 7 && n <= 15 ? null : w.phone
  }
  if (detail === 'initials') return /^[\p{L}.\s]{2,8}$/u.test(value.trim()) ? null : w.initials
  if (detail === 'address') return addressProblem(splitAddress(value), false, lang)
  return null
}

/** Every answer whose shape is wrong, keyed by box, for the page to show on the box. */
export function detailProblems(schema: FormSchema, values: FormValues, lang: DetailLang = 'en'): Record<string, string> {
  const out: Record<string, string> = {}
  for (const b of schema.boxes) {
    const p = detailProblem(b, values[b.key], lang)
    if (p) out[b.key] = p
  }
  return out
}

/** How a browser should treat the input for a box: the keyboard a phone shows and what it offers to fill in. */
export type DetailInputHints = { type: 'text' | 'tel' | 'email'; inputMode: 'text' | 'tel' | 'email'; autoComplete: string }

/**
 * A phone's own autofill knows a person's name, company, phone and email, so a box that means one of them says so.
 * A sensitive box and a plain box are never offered anything.
 */
export function detailInputHints(box: FormBox): DetailInputHints {
  const off: DetailInputHints = { type: 'text', inputMode: 'text', autoComplete: 'off' }
  const detail = detailOf(box)
  if (!detail || box.sensitive) return off
  switch (detail) {
    case 'phone':
      return { type: 'tel', inputMode: 'tel', autoComplete: 'tel' }
    case 'email':
      return { type: 'email', inputMode: 'email', autoComplete: 'email' }
    case 'legal_name':
    case 'company':
      return { ...off, autoComplete: 'organization' }
    case 'signer_name':
      return { ...off, autoComplete: 'name' }
    case 'title':
      return { ...off, autoComplete: 'organization-title' }
    default:
      return off
  }
}

/** The six lines of the address block, in the order they are asked, with what a browser offers for each. */
export const ADDRESS_LINES: ReadonlyArray<{ part: keyof AddressParts; autoComplete: string; inputMode: 'text' | 'numeric' }> = [
  { part: 'street', autoComplete: 'address-line1', inputMode: 'text' },
  { part: 'suite', autoComplete: 'address-line2', inputMode: 'text' },
  { part: 'city', autoComplete: 'address-level2', inputMode: 'text' },
  { part: 'state', autoComplete: 'address-level1', inputMode: 'text' },
  { part: 'zip', autoComplete: 'postal-code', inputMode: 'text' },
  { part: 'country', autoComplete: 'country-name', inputMode: 'text' },
]

// ── Filled in ahead ───────────────────────────────────────────────────────────────────────────────────────────────────

/** What the office knows of the party and the signer when a paper goes: the send window's words and the record's. */
export type PartyFacts = {
  signerName?: string | null
  signerTitle?: string | null
  signerEmail?: string | null
  /** The business they sign for, as the send window says it. */
  signingFor?: string | null
  /** The record's own name, address, phone and email. */
  partyName?: string | null
  partyAddress?: string | null
  partyPhone?: string | null
  partyEmail?: string | null
}

function word(s: string | null | undefined): string {
  return (s ?? '').replace(/\s+/g, ' ').trim()
}

/** What can be filled in ahead, by detail. A detail with nothing known is left out. */
export function knownDetails(facts: PartyFacts): Partial<Record<FormDetail, string>> {
  const out: Partial<Record<FormDetail, string>> = {}
  const set = (d: FormDetail, v: string) => {
    if (v) out[d] = v
  }
  set('legal_name', word(facts.signingFor) || word(facts.partyName))
  set('company', word(facts.partyName) || word(facts.signingFor))
  set('signer_name', word(facts.signerName))
  set('title', word(facts.signerTitle))
  set('email', word(facts.signerEmail) || word(facts.partyEmail))
  set('phone', formatPhone(facts.partyPhone))
  set('address', composeAddress(splitAddress(facts.partyAddress)))
  return out
}

/**
 * The values a paper starts with: each of the signer's boxes that is empty, means something we know, and is set to be
 * filled in ahead. Nothing typed is ever written over, and a sensitive box is never filled. `seeded` lists the boxes
 * this filled, so the send window can say how many.
 */
export function seedDetailValues(schema: FormSchema, facts: PartyFacts, existing: FormValues = {}): { values: FormValues; seeded: string[] } {
  const known = knownDetails(facts)
  const values: FormValues = { ...existing }
  const seeded: string[] = []
  for (const b of schema.boxes) {
    if (partyOf(b) !== 'signer' || aheadOf(b) !== 'known' || isFilled(values[b.key])) continue
    const v = known[detailOf(b)!]
    if (!v) continue
    values[b.key] = b.maxLength ? v.slice(0, b.maxLength) : v
    seeded.push(b.key)
  }
  return { values, seeded }
}

// ── What came back, beside what went ──────────────────────────────────────────────────────────────────────────────────

export type AnswerSource = 'as_sent' | 'changed' | 'typed' | 'empty'

function same(a: string | boolean | undefined, b: string | boolean | undefined): boolean {
  if (typeof a === 'string' && typeof b === 'string') return a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()
  return a === b
}

/** How an answer stands beside what the office sent: left as it was, changed, typed where nothing was, or left empty. */
export function answerSource(sent: string | boolean | undefined, answered: string | boolean | undefined): AnswerSource {
  if (!isFilled(answered)) return 'empty'
  if (!isFilled(sent)) return 'typed'
  return same(sent, answered) ? 'as_sent' : 'changed'
}

/** The words on the record's chip. */
export function answerSourceWords(source: AnswerSource): string {
  switch (source) {
    case 'as_sent':
      return 'as we sent it'
    case 'changed':
      return 'they changed it'
    case 'typed':
      return 'they typed it'
    case 'empty':
      return 'left empty'
  }
}

// ── Whose a box is, as a colour ───────────────────────────────────────────────────────────────────────────────────────

/** A box's party for the studio: the signer, the office after they sign, or words we print every time. */
export type BoxOwner = 'signer' | 'office' | 'printed'

export function boxOwner(box: FormBox): BoxOwner {
  if (box.type === 'constant') return 'printed'
  return partyOf(box) === 'office' ? 'office' : 'signer'
}

/** One colour a party, a status colour and so a literal: orange is theirs, blue is ours. */
export const OWNER_COLOR: Record<BoxOwner, string> = { signer: '#c2410c', office: '#1d4ed8', printed: '#1d4ed8' }

export function ownerName(owner: BoxOwner): string {
  return owner === 'signer' ? 'The signer' : owner === 'office' ? 'Us, after they sign' : 'Us, printed every time'
}

/** How many boxes each party has, for the studio's head. Printed words are ours and are not asked of anyone. */
export function ownerCounts(schema: FormSchema): Record<BoxOwner, number> {
  const out: Record<BoxOwner, number> = { signer: 0, office: 0, printed: 0 }
  for (const b of schema.boxes) out[boxOwner(b)]++
  return out
}

/** The party a new box is placed for, as the schema keeps it. */
export function partyForOwner(owner: Exclude<BoxOwner, 'printed'>): FormParty {
  return owner === 'office' ? 'office' : 'signer'
}
