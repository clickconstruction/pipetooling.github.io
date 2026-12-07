/**
 * Someone on no list, matched to a record we keep (punch list #452). A signed form's card, **Their details and our
 * records**, had nothing to set the answers beside when the paper went to someone on no list. This looks for the
 * signer on file: by their email, exact and without regard to capitals, then by their phone, by its last ten digits.
 *
 * A match is named and waits for a yes. Nothing is tied by itself, a name that only looks alike is never a match, and
 * a number kept hidden is never used, since it is not kept.
 *
 * Pure: no React, no supabase. The reads and the tie are `formOfferMatchIo.ts`; the card is `PaperDetailsOffer.tsx`.
 */
import { pluralNoun } from '../batchWords'
import { detailOf } from './formDetails'
import { onlyDigits, schemaForParty, type FormSchema, type FormValues } from './formSchema'

/** The list a matched record is on. */
export type MatchParty = 'customer' | 'supply_house' | 'trade'

/** A record's table: a person on file at a company, or the company's own row. */
export type MatchTable = 'customer_contact_persons' | 'supply_house_contacts' | 'gc_company_people' | 'customers' | 'supply_houses' | 'gc_companies'

const PERSON_TABLES: ReadonlyArray<MatchTable> = ['customer_contact_persons', 'supply_house_contacts', 'gc_company_people']

/** One record on file that holds an email or a phone, as a read found it. */
export type MatchCandidate = {
  table: MatchTable
  id: string
  party: MatchParty
  /** The person's name, for a person on file. Null for a company's own row. */
  personName: string | null
  businessName: string
  email?: string | null
  phone?: string | null
}

export type OfferMatch = MatchCandidate & { by: 'email' | 'phone' }

/** What to look for: the email and the phone the signer gave. Either may be missing. */
export type MatchLookUps = { email: string | null; phone: string | null }

/** An email as it is compared: trimmed, in small letters. Without an @ it is no email. */
export function emailKey(raw: string | null | undefined): string {
  const e = (raw ?? '').trim().toLowerCase()
  return e.includes('@') ? e : ''
}

/** A phone as it is compared: its last ten digits. Fewer than ten digits is no match for anything. */
export function phoneKey(raw: string | null | undefined): string {
  const d = onlyDigits(raw ?? '')
  return d.length >= 10 ? d.slice(-10) : ''
}

/**
 * The email and the phone to look for. What the signer wrote on the form comes first. The address the paper went to,
 * and a mobile they gave at a signing code, stand in when the form asked for neither.
 */
export function matchLookUps(schema: FormSchema, values: FormValues | null | undefined, paper: { signerEmail?: string | null; signerPhone?: string | null } = {}): MatchLookUps {
  const answered = (detail: 'email' | 'phone'): string => {
    for (const b of schemaForParty(schema, 'signer').boxes) {
      if (b.sensitive || detailOf(b) !== detail) continue
      const v = values?.[b.key]
      if (typeof v === 'string' && v.trim()) return v.trim()
    }
    return ''
  }
  const email = emailKey(answered('email')) || emailKey(paper.signerEmail)
  const phone = phoneKey(answered('phone')) || phoneKey(paper.signerPhone)
  return { email: email || null, phone: phone || null }
}

/** Whether there is anything to look for. */
export function hasLookUps(look: MatchLookUps): boolean {
  return Boolean(look.email || look.phone)
}

/** The most matches the card names. More than that is said as a count. */
export const MATCH_LIMIT = 3

/**
 * The records that match, in the order the card names them: by email before by phone, and a person on file before a
 * company's own row. A record is named once, by the first thing it matched on. A read is never trusted to have
 * compared exactly: each candidate is compared again here.
 */
export function offerMatches(candidates: ReadonlyArray<MatchCandidate>, look: MatchLookUps): OfferMatch[] {
  const out: OfferMatch[] = []
  const seen = new Set<string>()
  const take = (by: 'email' | 'phone') => {
    const wanted = by === 'email' ? look.email : look.phone
    if (!wanted) return
    const hits = candidates.filter((c) => (by === 'email' ? emailKey(c.email) : phoneKey(c.phone)) === wanted)
    const ranked = [...hits].sort((a, b) => Number(PERSON_TABLES.includes(b.table)) - Number(PERSON_TABLES.includes(a.table)))
    for (const c of ranked) {
      const key = `${c.table}:${c.id}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ ...c, by })
    }
  }
  take('email')
  take('phone')
  return out
}

function partyWords(party: MatchParty): string {
  return party === 'customer' ? 'a customer' : party === 'supply_house' ? 'a supply house' : 'a trade company'
}

/** The line that names a match: whose email or phone it is, and where they are. */
export function matchLine(m: OfferMatch): string {
  const what = m.by === 'email' ? 'Their email' : 'Their phone'
  const business = m.businessName.trim() || 'a company we keep'
  const person = (m.personName ?? '').trim()
  if (person) return `${what} is ${person}’s, at ${business}, ${partyWords(m.party)}.`
  return `${what} is the one on file for ${business}, ${partyWords(m.party)}.`
}

/** The press on a match. It names the act and where they go, as **Add to a list** does for a company we keep. */
export function matchPress(m: Pick<OfferMatch, 'businessName'>): string {
  return `Add to ${m.businessName.trim() || 'this company'}`
}

/** The line over the matches. */
export function matchLead(count: number): string {
  if (count === 1) return 'We may have them on file already. Nothing is tied until you press.'
  return `${count} ${pluralNoun('record', count)} on file may be them. Nothing is tied until you press.`
}

/** The line under the matches when more were found than the card names. */
export function matchMoreWords(total: number): string {
  const more = total - MATCH_LIMIT
  return more > 0 ? `${more} more ${pluralNoun('record', more)} ${more === 1 ? 'holds' : 'hold'} the same email or phone. Use Add to a list to pick one of them.` : ''
}

/** The toast after a yes. */
export function matchedWords(signerName: string, m: Pick<OfferMatch, 'businessName'>): string {
  const name = signerName.trim()
  return `${name ? `${name} is` : 'They are'} with ${m.businessName.trim() || 'the company'} now. This paper came with them.`
}
