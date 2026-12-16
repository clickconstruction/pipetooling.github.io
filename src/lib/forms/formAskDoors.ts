/**
 * The other doors that send a form (punch list #452): which form a send fills in ahead, and what a door knows of who
 * it goes to. **Send a paper** to an outside company was the first door (`usePaperAsk`). A roster person's own paper,
 * from People → Contracts and from Send a paper's person step, is the second. A site's **Ask every outside company on
 * this site…** is the third: it has no window for one company, so it fills in what is known and shows no list.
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

/** A trade company a sub works for, as far as a form is filled from it. */
export type PersonCompanyFacts = { name?: string | null; address?: string | null; phone?: string | null; email?: string | null }

/**
 * What the roster says of a person, as the facts a form is filled from. A person's row keeps a phone and an email. A
 * sub who is kept with a trade company signs for it, so that company's name and address are known too, and its phone
 * and email stand in where the person's row has none. A person with no company leaves a legal name, a company and an
 * address empty for the office to fill.
 */
export function personRecordFacts(
  person: { phone?: string | null; email?: string | null } | null,
  company: PersonCompanyFacts | null = null,
): Pick<PartyFacts, 'partyName' | 'partyAddress' | 'partyPhone' | 'partyEmail'> {
  const word = (s: string | null | undefined) => (s ?? '').trim() || null
  return { partyName: word(company?.name), partyAddress: word(company?.address), partyPhone: word(person?.phone) ?? word(company?.phone), partyEmail: word(person?.email) ?? word(company?.email) }
}

/**
 * What a person's own roster row holds for the boxes the signing page fills from it (finding 997). The page reads the
 * person's row alone, never the company they are kept with, so a company's phone does not count here. A name is always
 * held: the page falls back to the name the paper is for.
 */
export function rosterHoldsOf(person: { phone?: string | null; email?: string | null } | null): { person_name: boolean; person_phone: boolean; person_email: boolean } {
  return { person_name: true, person_phone: Boolean((person?.phone ?? '').trim()), person_email: Boolean((person?.email ?? '').trim()) }
}

/**
 * What a site's ask knows of one company when its paper is a form: the company's own record and who signs for it.
 * Nothing comes from the site, so a link that goes astray says nothing about the place. The ask types no title.
 */
export function siteAskFacts(
  company: { name: string; signer: { name: string; email: string } | null },
  record: Pick<PartyFacts, 'partyName' | 'partyAddress' | 'partyPhone' | 'partyEmail'> | null,
): PartyFacts {
  const name = company.name.trim()
  const signer = (company.signer?.name ?? '').trim()
  return {
    partyName: record?.partyName ?? (name || null),
    partyAddress: record?.partyAddress ?? null,
    partyPhone: record?.partyPhone ?? null,
    partyEmail: record?.partyEmail ?? null,
    signerName: signer || null,
    signerTitle: null,
    signerEmail: (company.signer?.email ?? '').trim() || null,
    // A sub with no company is listed under their own name: they sign for themselves, and no business is named.
    signingFor: name && name.toLowerCase() !== signer.toLowerCase() ? name : null,
  }
}
