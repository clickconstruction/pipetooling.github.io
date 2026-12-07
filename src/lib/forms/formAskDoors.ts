/**
 * The other doors that send a form (punch list #452): which form a send fills in ahead, and what a door knows of who
 * it goes to. **Send a paper** to an outside company was the first door (`usePaperAsk`). A roster person's own paper,
 * from People → Contracts and from Send a paper's person step, is the second.
 *
 * Pure: no React, no supabase. The reads are `formSeedIo.ts`; the list's lines are `formAsk.ts`.
 */
import type { QuickSendPlan } from '../contractsQuickSend'
import type { PartyFacts } from './formDetails'

/** A Contract library entry, as far as a send needs it to find its form. */
export type AskBookRow = { id: string; document_name: string; form_template_id?: string | null }

/** The copy a send goes to, when one is already written. A read that carries no form names the library entry it came from. */
export type AskSendRow = { status: string; form_template_id?: string | null; applied_contract_template_document_id?: string | null }

/**
 * The form a send fills in ahead, or null when it fills nothing: a paper of words, a copy that is already out (it
 * keeps what it went with the first time), a signed paper, and a pick with nothing to sign.
 *
 * A pick that writes its row at Send takes the form of the library entry it is written from. A copy that is already
 * written and has never gone out takes its own form, or the form of the entry it came from.
 */
export function askFormOfSend(input: { again: boolean; plan: QuickSendPlan | null; row: AskSendRow | null; book: ReadonlyArray<AskBookRow> }): string | null {
  const { again, plan, row, book } = input
  if (again) return null
  const formOfEntry = (id: string | null | undefined): string | null => (id ? book.find((d) => d.id === id)?.form_template_id ?? null : null)
  if (plan && (plan.kind === 'fill' || plan.kind === 'insert')) return plan.source.kind === 'book' ? formOfEntry(plan.source.appliedTemplateDocumentId) : null
  if (plan?.kind === 'no-content') return null
  if (!row || row.status !== 'unsent') return null
  return row.form_template_id || formOfEntry(row.applied_contract_template_document_id)
}

/**
 * What the roster says of a person, as the facts a form is filled from. A person's row keeps a phone and an email. It
 * keeps no company and no mailing address, so a legal name, a company and an address start empty for the office to fill.
 */
export function personRecordFacts(person: { phone?: string | null; email?: string | null } | null): Pick<PartyFacts, 'partyName' | 'partyAddress' | 'partyPhone' | 'partyEmail'> {
  const word = (s: string | null | undefined) => (s ?? '').trim() || null
  return { partyName: null, partyAddress: null, partyPhone: word(person?.phone), partyEmail: word(person?.email) }
}
