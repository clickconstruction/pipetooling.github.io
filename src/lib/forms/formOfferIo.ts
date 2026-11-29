/**
 * The reads and writes behind **Their details and our records** (punch list #452): the record a signed paper was sent
 * to, as its contact names it, and one column of one row written for each detail the office adds.
 *
 * Each write goes through its table's own policies, as the office's hand on that record would. A write the database
 * refuses is answered with its reason and the rest go on. The kernel is `formOffer.ts`.
 */
import { supabase } from '../supabase'
import { formatErrorMessage, withSupabaseRetry } from '../../utils/errorHandling'
import type { OfferBusiness, OfferParty, OfferPerson, OfferWrite } from './formOffer'

type ContactRow = {
  customer_id: string | null
  customer_contact_person_id: string | null
  supply_house_id: string | null
  supply_house_contact_id: string | null
  gc_company_id: string | null
  gc_company_person_id: string | null
}

async function one<T>(table: string, columns: string, id: string, what: string): Promise<T | null> {
  const row = await withSupabaseRetry(async () => supabase.from(table as never).select(columns).eq('id', id).maybeSingle(), what)
  return (row as unknown as T | null) ?? null
}

async function customer(id: string): Promise<OfferBusiness | null> {
  const r = await one<{ id: string; name: string | null; address: string | null }>('customers', 'id, name, address', id, 'read the customer')
  // A customer's own row keeps no phone and no email of its own: its people do.
  return r ? { table: 'customers', id: r.id, name: r.name ?? '', address: r.address, phone: undefined, email: undefined } : null
}

async function supplyHouse(id: string): Promise<OfferBusiness | null> {
  const r = await one<{ id: string; name: string | null; address: string | null; phone: string | null }>('supply_houses', 'id, name, address, phone', id, 'read the supply house')
  return r ? { table: 'supply_houses', id: r.id, name: r.name ?? '', address: r.address, phone: r.phone, email: undefined } : null
}

async function tradeCompany(id: string): Promise<OfferBusiness | null> {
  const r = await one<{ id: string; name: string | null; address: string | null; phone: string | null; email: string | null }>('gc_companies', 'id, name, address, phone, email', id, 'read the trade company')
  return r ? { table: 'gc_companies', id: r.id, name: r.name ?? '', address: r.address, phone: r.phone, email: r.email } : null
}

/**
 * The record a paper was sent to: its company and, when the paper went to a person there, that person. A paper with
 * no party, or one whose party is on no list, answers neither.
 */
export async function readOfferParty(documentId: string): Promise<OfferParty> {
  const doc = await one<{ party_contact_id: string | null }>('person_contract_documents', 'party_contact_id', documentId, 'read the paper')
  if (!doc?.party_contact_id) return { business: null, person: null }
  const c = await one<ContactRow>('contacts', 'customer_id, customer_contact_person_id, supply_house_id, supply_house_contact_id, gc_company_id, gc_company_person_id', doc.party_contact_id, 'read who the paper is with')
  if (!c) return { business: null, person: null }
  if (c.customer_contact_person_id) {
    const p = await one<{ id: string; name: string | null; email: string | null; phone: string | null; customer_id: string | null }>('customer_contact_persons', 'id, name, email, phone, customer_id', c.customer_contact_person_id, 'read the person')
    const person: OfferPerson | null = p ? { table: 'customer_contact_persons', id: p.id, name: p.name ?? '', email: p.email, phone: p.phone, title: undefined } : null
    return { business: p?.customer_id ? await customer(p.customer_id) : null, person }
  }
  if (c.supply_house_contact_id) {
    const p = await one<{ id: string; name: string | null; label: string | null; email: string | null; phone: string | null; supply_house_id: string | null }>('supply_house_contacts', 'id, name, label, email, phone, supply_house_id', c.supply_house_contact_id, 'read the rep')
    // A rep's role is one of three jobs the app routes mail by, never a title: a title has no place there.
    const person: OfferPerson | null = p ? { table: 'supply_house_contacts', id: p.id, name: p.name?.trim() || p.label?.trim() || 'their rep', email: p.email, phone: p.phone, title: undefined } : null
    return { business: p?.supply_house_id ? await supplyHouse(p.supply_house_id) : null, person }
  }
  if (c.gc_company_person_id) {
    const p = await one<{ id: string; name: string | null; email: string | null; role: string | null; company_id: string | null }>('gc_company_people', 'id, name, email, role, company_id', c.gc_company_person_id, 'read the person')
    const person: OfferPerson | null = p ? { table: 'gc_company_people', id: p.id, name: p.name ?? '', email: p.email, phone: undefined, title: p.role } : null
    return { business: p?.company_id ? await tradeCompany(p.company_id) : null, person }
  }
  if (c.customer_id) return { business: await customer(c.customer_id), person: null }
  if (c.supply_house_id) return { business: await supplyHouse(c.supply_house_id), person: null }
  if (c.gc_company_id) return { business: await tradeCompany(c.gc_company_id), person: null }
  return { business: null, person: null }
}

export type OfferWriteResult = { write: OfferWrite; ok: true } | { write: OfferWrite; ok: false; why: string }

/**
 * Write each detail to its own column, one at a time. A write that fails, or that changes no row because the caller
 * may not write that record, is answered with its reason, and the rest go on.
 */
export async function writeOffer(writes: ReadonlyArray<OfferWrite>): Promise<OfferWriteResult[]> {
  const out: OfferWriteResult[] = []
  for (const w of writes) {
    try {
      const rows = await withSupabaseRetry(async () => supabase.from(w.table as never).update({ [w.column]: w.value } as never).eq('id', w.id).select('id'), `keep the ${w.column}`)
      if (Array.isArray(rows) && rows.length === 0) out.push({ write: w, ok: false, why: 'Your role may not change that record.' })
      else out.push({ write: w, ok: true })
    } catch (e) {
      out.push({ write: w, ok: false, why: formatErrorMessage(e, 'The record did not take it.') })
    }
  }
  return out
}
