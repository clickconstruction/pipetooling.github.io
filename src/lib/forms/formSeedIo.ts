/**
 * What the send window reads and writes to fill a form in ahead (punch list #452): the form's boxes, what the party's
 * own record says of it, and the values the paper opens with, written on the paper's row before the email goes.
 *
 * The signing page already opens a form with the values an office surface wrote on the unsent row (the lien waiver's
 * picker did it first), so nothing but the row is written and no function changes. The kernel is `formAsk.ts`.
 */
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import type { FormSchema, FormValues } from './formSchema'
import type { PartyFacts } from './formDetails'
import { personRecordFacts, rosterHoldsOf, type PersonCompanyFacts } from './formAskDoors'
import type { RosterHolds } from './formAsk'

/** A form's boxes, or null when the Book entry's form is gone. */
export async function readFormSchema(formTemplateId: string): Promise<FormSchema | null> {
  const row = await withSupabaseRetry(async () => supabase.from('contract_form_templates').select('schema').eq('id', formTemplateId).maybeSingle(), 'read the form')
  const schema = (row as unknown as { schema?: FormSchema } | null)?.schema
  return schema && Array.isArray(schema.boxes) ? schema : null
}

/** What a party's own record says of it. A read that finds no row answers nothing known, never an error. */
export type PartyRecordFacts = Pick<PartyFacts, 'partyName' | 'partyAddress' | 'partyPhone' | 'partyEmail'>

export async function readPartyRecordFacts(business: { table: 'customers' | 'supply_houses' | 'gc_companies'; id: string }): Promise<PartyRecordFacts> {
  if (business.table === 'gc_companies') {
    // A trade company's own record (punch list #439): its name, its address, and the number and address of its main contact.
    const row = await withSupabaseRetry(async () => supabase.from('gc_companies').select('name, address, phone, email').eq('id', business.id).maybeSingle(), 'read the trade company')
    const r = row as { name?: string | null; address?: string | null; phone?: string | null; email?: string | null } | null
    return { partyName: r?.name ?? null, partyAddress: r?.address || null, partyPhone: r?.phone || null, partyEmail: r?.email || null }
  }
  if (business.table === 'customers') {
    const row = await withSupabaseRetry(async () => supabase.from('customers').select('name, address, billing_email').eq('id', business.id).maybeSingle(), 'read the customer')
    const r = row as { name?: string | null; address?: string | null; billing_email?: string | null } | null
    return { partyName: r?.name ?? null, partyAddress: r?.address ?? null, partyPhone: null, partyEmail: r?.billing_email ?? null }
  }
  const row = await withSupabaseRetry(async () => supabase.from('supply_houses').select('name, address, phone').eq('id', business.id).maybeSingle(), 'read the supply house')
  const r = row as { name?: string | null; address?: string | null; phone?: string | null } | null
  return { partyName: r?.name ?? null, partyAddress: r?.address ?? null, partyPhone: r?.phone ?? null, partyEmail: null }
}

/**
 * What the roster says of one person: their phone and their email, and for a sub kept with a trade company, that
 * company's name, address, phone and email. A person with no row answers nothing known. A company that does not read
 * is left out, and the person's own facts still answer.
 */
/** A roster person's facts, and what their own row holds for the boxes the signing page fills from it. */
export type PersonRecordFacts = PartyRecordFacts & { rosterHolds?: RosterHolds }

export async function readPersonRecordFacts(personId: string): Promise<PersonRecordFacts> {
  const row = await withSupabaseRetry(async () => supabase.from('people').select('phone, email').eq('id', personId).maybeSingle(), 'read the person')
  let company: PersonCompanyFacts | null = null
  try {
    const link = await supabase.from('person_trade_companies').select('company_id').eq('person_id', personId).limit(1).maybeSingle()
    const companyId = (link.data as { company_id?: string | null } | null)?.company_id
    if (!link.error && companyId) {
      const found = await supabase.from('gc_companies').select('name, address, phone, email').eq('id', companyId).maybeSingle()
      if (!found.error) company = found.data as PersonCompanyFacts | null
    }
  } catch {
    /* the person's own facts still answer */
  }
  const person = row as { phone?: string | null; email?: string | null } | null
  // A person the read does not find says nothing of what the roster holds: the signing page may still find them.
  return person ? { ...personRecordFacts(person, company), rosterHolds: rosterHoldsOf(person) } : personRecordFacts(person, company)
}

/**
 * Write the values a paper opens with. A paper that is signed is never touched.
 *
 * A paper that has never gone out takes the office's lines as they stand now: `covers` names every line the ask list
 * holds, and each is set to what the list says or emptied, so a send that failed and is pressed again after a line was
 * changed sends the change, and a line the office emptied stays empty. Any other value the row holds is left alone.
 *
 * A paper that is already out keeps what it went with the first time, and only its empty lines are filled.
 * Answers how many lines it wrote.
 */
export async function writeSeedValues(docId: string, seeds: FormValues, covers: ReadonlyArray<string> = []): Promise<number> {
  const keys = Object.keys(seeds)
  const row = await withSupabaseRetry(async () => supabase.from('person_contract_documents').select('status, form_values').eq('id', docId).maybeSingle(), 'read the paper')
  const r = row as { status?: string | null; form_values?: unknown } | null
  if (!r || r.status === 'signed') return 0
  const held = r.form_values && typeof r.form_values === 'object' && !Array.isArray(r.form_values) ? (r.form_values as FormValues) : {}
  const next: FormValues = { ...held }
  let filled = 0
  if (r.status === 'unsent') {
    for (const k of covers) {
      if (k in next && !(k in seeds)) {
        delete next[k]
        filled++
      }
    }
    for (const k of keys) {
      if (next[k] === seeds[k]) continue
      next[k] = seeds[k]!
      filled++
    }
  } else {
    for (const k of keys) {
      const has = next[k]
      if (typeof has === 'boolean' ? has : typeof has === 'string' && has.trim() !== '') continue
      next[k] = seeds[k]!
      filled++
    }
  }
  if (filled === 0) return 0
  await withSupabaseRetry(async () => supabase.from('person_contract_documents').update({ form_values: next }).eq('id', docId), 'fill the form in ahead')
  // What the paper opens with is kept a second time, where no signing writes over it (v2.8895), so the signed record
  // can say which answers the signer changed. It is a step of its own: a database that has no such column yet, or a
  // write that fails, leaves the paper filled in ahead all the same.
  try {
    const kept = await supabase.from('person_contract_documents').update({ form_sent_values: next } as never).eq('id', docId)
    if (kept.error) throw kept.error
  } catch {
    /* the paper went filled in; only the record's marks are lost */
  }
  return filled
}

/**
 * What a paper opened with when it was sent, or null when nothing was filled in ahead, the paper is older than the
 * column, or the read fails for any reason. Never throws: the record draws without its marks.
 */
export async function readSentValues(docId: string): Promise<FormValues | null> {
  try {
    const res = await supabase.from('person_contract_documents').select('form_sent_values' as never).eq('id', docId).maybeSingle()
    if (res.error) return null
    const v = (res.data as unknown as { form_sent_values?: unknown } | null)?.form_sent_values
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as FormValues) : null
  } catch {
    return null
  }
}
