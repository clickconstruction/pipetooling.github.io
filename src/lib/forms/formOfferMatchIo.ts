/**
 * The reads and the one tie behind a match for someone on no list (punch list #452). The reads look in the lists a
 * paper's party can be on: a customer's people and its billing address, a supply house's reps and its own number, a
 * trade company's people and its own number and address. Each is read under its table's own policies.
 *
 * The tie is the act **Add to a list** ends in (`name_contact`): the paper's contact points at the record, or folds
 * into the contact that already is that record, and its papers follow. The kernel is `formOfferMatch.ts`.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { namePartyContact, readListPerson } from '../documents/paperPartyIo'
import type { MatchCandidate, MatchLookUps, OfferMatch } from './formOfferMatch'

type Row = Record<string, string | null | undefined>

/** A value as an exact pattern: the three characters a pattern reads as its own are escaped. */
function exact(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`)
}

async function rows(table: string, columns: string, column: string, pattern: string, live?: string): Promise<Row[]> {
  const found = await withSupabaseRetry(async () => {
    let q = supabase.from(table as never).select(columns).ilike(column, pattern)
    if (live) q = q.is(live, null)
    return q.limit(20)
  }, 'look for them on file')
  return ((found ?? []) as unknown as Row[]).filter((r) => typeof r.id === 'string')
}

async function names(table: string, ids: ReadonlyArray<string>): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter(Boolean))]
  if (wanted.length === 0) return new Map()
  const found = await withSupabaseRetry(async () => supabase.from(table as never).select('id, name').in('id', wanted), 'read the company')
  return new Map(((found ?? []) as unknown as Array<{ id: string; name: string | null }>).map((r) => [r.id, (r.name ?? '').trim()]))
}

/**
 * Every record on file that may hold the email or the phone. The reads are loose on purpose, a phone by its last four
 * digits, and the kernel compares each one exactly. An email that holds a star is not looked for: a read takes the
 * star as a wild card. Throws with the reason.
 */
export async function readMatchCandidates(look: MatchLookUps): Promise<MatchCandidate[]> {
  const email = look.email && !look.email.includes('*') ? exact(look.email) : null
  const phone = look.phone ? `%${look.phone.slice(-4)}%` : null
  const none: Promise<Row[]> = Promise.resolve([])
  const [custPeopleE, repsE, tradePeopleE, tradesE, customersE, custPeopleP, repsP, housesP, tradesP] = await Promise.all([
    email ? rows('customer_contact_persons', 'id, name, email, phone, customer_id', 'email', email) : none,
    email ? rows('supply_house_contacts', 'id, name, label, email, phone, supply_house_id', 'email', email, 'archived_at') : none,
    email ? rows('gc_company_people', 'id, name, email, company_id', 'email', email, 'removed_at') : none,
    email ? rows('gc_companies', 'id, name, email, phone', 'email', email) : none,
    email ? rows('customers', 'id, name, billing_email', 'billing_email', email, 'archived_at') : none,
    phone ? rows('customer_contact_persons', 'id, name, email, phone, customer_id', 'phone', phone) : none,
    phone ? rows('supply_house_contacts', 'id, name, label, email, phone, supply_house_id', 'phone', phone, 'archived_at') : none,
    phone ? rows('supply_houses', 'id, name, phone', 'phone', phone) : none,
    phone ? rows('gc_companies', 'id, name, email, phone', 'phone', phone) : none,
  ])
  const custPeople = [...custPeopleE, ...custPeopleP]
  const reps = [...repsE, ...repsP]
  const [customerNames, houseNames, tradeNames] = await Promise.all([
    names('customers', custPeople.map((r) => r.customer_id ?? '')),
    names('supply_houses', reps.map((r) => r.supply_house_id ?? '')),
    names('gc_companies', tradePeopleE.map((r) => r.company_id ?? '')),
  ])
  const out: MatchCandidate[] = []
  for (const r of custPeople) out.push({ table: 'customer_contact_persons', id: r.id!, party: 'customer', personName: (r.name ?? '').trim() || 'someone', businessName: customerNames.get(r.customer_id ?? '') ?? '', email: r.email, phone: r.phone })
  for (const r of reps) out.push({ table: 'supply_house_contacts', id: r.id!, party: 'supply_house', personName: (r.name ?? '').trim() || (r.label ?? '').trim() || 'a rep', businessName: houseNames.get(r.supply_house_id ?? '') ?? '', email: r.email, phone: r.phone })
  for (const r of tradePeopleE) out.push({ table: 'gc_company_people', id: r.id!, party: 'trade', personName: (r.name ?? '').trim() || 'someone', businessName: tradeNames.get(r.company_id ?? '') ?? '', email: r.email })
  for (const r of [...tradesE, ...tradesP]) out.push({ table: 'gc_companies', id: r.id!, party: 'trade', personName: null, businessName: (r.name ?? '').trim(), email: r.email, phone: r.phone })
  for (const r of customersE) out.push({ table: 'customers', id: r.id!, party: 'customer', personName: null, businessName: (r.name ?? '').trim(), email: r.billing_email })
  for (const r of housesP) out.push({ table: 'supply_houses', id: r.id!, party: 'supply_house', personName: null, businessName: (r.name ?? '').trim(), phone: r.phone })
  return out
}

/** The paper's own contact and the signer it kept: who a match would tie. Null for a paper that is no party's. */
export async function readMatchPaper(documentId: string): Promise<{ contactId: string; signerName: string; signerEmail: string } | null> {
  try {
    const p = await readListPerson(documentId)
    return { contactId: p.contactId, signerName: p.name, signerEmail: p.email }
  } catch {
    return null
  }
}

/**
 * Tie the paper's contact to a matched record. A person on file is the record itself. On a supply house's or a trade
 * company's own row the signer is named as someone there, as **Add to a list** names a rep with no address. A customer
 * matched by its billing address is the customer. Throws with words the office can act on.
 */
export async function tieMatch(contactId: string, match: Pick<OfferMatch, 'table' | 'id' | 'party' | 'personName'>, signerName: string): Promise<void> {
  const onCompanyRow = match.personName == null && match.table !== 'customers'
  await namePartyContact(contactId, { table: match.table, id: match.id }, match.party, onCompanyRow ? signerName : undefined)
}
