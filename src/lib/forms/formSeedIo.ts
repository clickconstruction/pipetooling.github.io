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

/** A form's boxes, or null when the Book entry's form is gone. */
export async function readFormSchema(formTemplateId: string): Promise<FormSchema | null> {
  const row = await withSupabaseRetry(async () => supabase.from('contract_form_templates').select('schema').eq('id', formTemplateId).maybeSingle(), 'read the form')
  const schema = (row as unknown as { schema?: FormSchema } | null)?.schema
  return schema && Array.isArray(schema.boxes) ? schema : null
}

/** What a party's own record says of it. A read that finds no row answers nothing known, never an error. */
export type PartyRecordFacts = Pick<PartyFacts, 'partyName' | 'partyAddress' | 'partyPhone' | 'partyEmail'>

export async function readPartyRecordFacts(business: { table: 'customers' | 'supply_houses'; id: string }): Promise<PartyRecordFacts> {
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
 * Write the values a paper opens with. A paper that is signed is never touched. A value the row already holds stays:
 * a copy sent again keeps what it went with the first time, and only its empty lines are filled.
 * Answers how many lines it filled.
 */
export async function writeSeedValues(docId: string, seeds: FormValues): Promise<number> {
  const keys = Object.keys(seeds)
  if (keys.length === 0) return 0
  const row = await withSupabaseRetry(async () => supabase.from('person_contract_documents').select('status, form_values').eq('id', docId).maybeSingle(), 'read the paper')
  const r = row as { status?: string | null; form_values?: unknown } | null
  if (!r || r.status === 'signed') return 0
  const held = r.form_values && typeof r.form_values === 'object' && !Array.isArray(r.form_values) ? (r.form_values as FormValues) : {}
  const next: FormValues = { ...held }
  let filled = 0
  for (const k of keys) {
    const has = next[k]
    if (typeof has === 'boolean' ? has : typeof has === 'string' && has.trim() !== '') continue
    next[k] = seeds[k]!
    filled++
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
