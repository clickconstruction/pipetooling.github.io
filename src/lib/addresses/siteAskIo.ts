/**
 * The reads and the one send behind *Ask every outside company on this site* (punch list #439). One interface, so the
 * window is handed a fake in its smoke; one implementation on the functions Send a paper already uses.
 *
 * **`ask` leaves the building.** It writes the paper's row for the site, when no copy can go again, and emails the
 * company its own link. It is the road Documents → Agreements → Send a paper takes for one company, with the site
 * named: the same contact, the same row, the same send function. Nothing here is a new table, column or function.
 */
import { partyPaperName } from '../contracts/paperParty'
import { materializeQuickSendRow, sendPersonPaperForSignature } from '../contracts/personPaperSendIo'
import { quickSendNoContentWords, quickSendPlan, quickSendPlanWrites, quickSendReusablePersonRow, resolveQuickSendSource } from '../contractsQuickSend'
import { readAgreementsSendBook, type AgreementsSendBook } from '../documents/agreementsSendIo'
import { supabase } from '../supabase'
import { withSupabaseRetry } from '../../utils/errorHandling'
import { findCompanyPeopleContacts, findPartyContacts, makeContactForAddress, readContactForAddress, readPartyContact } from '../documents/paperPartyIo'
import type { PlaceAnswer } from './lookAlikes'
import { paperSiteColumns, personSitePlan, rowsForSite, type PaperSite } from './paperSite'
import type { SiteCompany, SiteCompanySeen, SiteOtherPaper } from './siteCompanies'
import { readSiteCompanies, type SiteReach } from './siteCompaniesIo'
import { askCovers, askValues, type AskDoor } from '../forms/formAsk'
import { askFormOfSend, siteAskFacts } from '../forms/formAskDoors'
import type { PartyFacts } from '../forms/formDetails'
import { readFormSchema, readPartyRecordFacts, readPersonRecordFacts, writeSeedValues } from '../forms/formSeedIo'

export type SiteAskInput = { company: SiteCompany; documentName: string; site: PaperSite; book: AgreementsSendBook; answers: ReadonlyArray<PlaceAnswer> }

export interface SiteAskIo {
  /** The library and every paper that is out, as Send a paper reads them. */
  readBook(): Promise<AgreementsSendBook>
  /** The outside companies on the site's jobs and bids. */
  readCompanies(reach: SiteReach): Promise<SiteCompanySeen[]>
  /**
   * The names a company's papers are kept under: one for each contact that is the company, and one for each person
   * on file there (finding 531: a paper sent to a rep is filed under the rep). A read alone.
   */
  paperNamesOf(company: SiteCompany): Promise<string[]>
  /** Who holds each of these papers, by its row: the ones the site names that no listed company holds. A read alone. */
  otherHolders?(paperIds: ReadonlyArray<string>): Promise<SiteOtherPaper[]>
  /** Write the paper's row for the site when none can go again, and email the company its link. Throws with the reason. */
  ask(input: SiteAskInput): Promise<void>
}

/** A company that is a record the papers know: a supply house, or the GC as a customer. A trade company is found by its address. */
const recordOf = (c: SiteCompany): { table: 'supply_houses' | 'customers'; id: string } | null => (c.kind === 'supply_house' ? { table: 'supply_houses', id: c.id } : c.kind === 'gc' ? { table: 'customers', id: c.id } : null)

/** The list a company is kept in, for its contacts: a supply house, the GC as a customer, a trade company. A sub is a person. */
const businessOf = (c: SiteCompany): { table: 'supply_houses' | 'customers' | 'gc_companies'; id: string } | null =>
  c.kind === 'supply_house' ? { table: 'supply_houses', id: c.id } : c.kind === 'gc' ? { table: 'customers', id: c.id } : c.kind === 'trade' ? { table: 'gc_companies', id: c.id } : null

/**
 * Fill a form in ahead for one company (punch list #452, the third door): after its row is there and before its email
 * goes, as Send a paper does for one company. Only a paper that has never gone out is filled. It never throws: a form
 * or a record that does not read, or a row that refuses the values, leaves the paper to go with nothing filled in.
 */
async function fillAhead(documentId: string, formTemplateId: string | null, facts: () => Promise<PartyFacts>, door: AskDoor = {}): Promise<void> {
  if (!formTemplateId) return
  try {
    const schema = await readFormSchema(formTemplateId)
    if (!schema) return
    await writeSeedValues(documentId, askValues(schema, await facts(), {}, door), askCovers(schema, door))
  } catch {
    /* the paper goes as it is */
  }
}

/** A record's facts, or none when it does not read: the company's name and its signer are still known. */
async function recordFacts(read: () => ReturnType<typeof readPartyRecordFacts>): Promise<Awaited<ReturnType<typeof readPartyRecordFacts>> | null> {
  try {
    return await read()
  } catch {
    return null
  }
}

export const supabaseSiteAskIo: SiteAskIo = {
  readBook: () => readAgreementsSendBook(),
  readCompanies: (reach) => readSiteCompanies(reach),
  async paperNamesOf(company) {
    const business = businessOf(company)
    if (business) {
      // The company's own contacts, then each person's on file there. A trade company is also found by its main
      // contact's address, as it was before it had a row in Who is it with?.
      const [own, people, known] = await Promise.all([
        findPartyContacts(business),
        findCompanyPeopleContacts(business),
        company.kind === 'trade' && company.signer?.email ? readContactForAddress(company.signer.email) : Promise.resolve(null),
      ])
      return [...new Set([...own, ...people, ...(known ? [known.contactId] : [])])].map((id) => partyPaperName(id))
    }
    // A roster sub's own paper is filed under the sub's own name, with no party on it.
    if (company.kind === 'sub' && company.signer?.name) return [company.signer.name]
    return []
  },
  async otherHolders(paperIds) {
    if (paperIds.length === 0) return []
    const rows = await withSupabaseRetry(
      async () => supabase.from('person_contract_documents').select('id, person_name, party_name, signer_name, signer_printed_name, status, signed_at, sent_at, signer_last_viewed_at').in('id', [...paperIds]),
      'read who else holds the paper',
    )
    return (rows ?? []) as unknown as SiteOtherPaper[]
  },
  async ask({ company, documentName, site, book, answers }) {
    const signer = company.signer
    if (!signer) throw new Error('Nobody to sign is on file.')
    if (company.kind === 'sub') {
      // A sub signs their own paper, with the site named on it. The send fills who they sign for from their company.
      const { plan, signed, existing } = personSitePlan({ documentName, personName: signer.name, book: book.book, personDocuments: book.personDocuments, site, answers })
      if (signed) throw new Error(`${signer.name} signed ${documentName} for this site already.`)
      if (plan.kind === 'no-content') throw new Error(quickSendNoContentWords(documentName))
      const id = quickSendPlanWrites(plan) ? await materializeQuickSendRow({ personName: signer.name, documentName, plan, site: paperSiteColumns(site, false) }) : plan.docId
      // A sub's own form: the roster fills its own lines when the page opens, and their trade company is what else is known.
      await fillAhead(id, askFormOfSend({ again: existing?.status === 'sent', plan, row: existing, book: book.book }), async () => siteAskFacts(company, await recordFacts(() => readPersonRecordFacts(company.id))), { roster: true })
      await sendPersonPaperForSignature({ documentId: id, mode: 'email', signerEmail: signer.email, signerName: signer.name, signerTitle: '' })
      return
    }
    const record = recordOf(company)
    const contactId = record ? await readPartyContact(record) : await makeContactForAddress(signer.email, signer.name)
    const storedName = partyPaperName(contactId)
    const source = resolveQuickSendSource({ documentName, templateDocuments: book.book, personDocuments: book.personDocuments })
    // The copy to send again is one for this site: a paper for another site, or for none, is left as it is.
    const existing = quickSendReusablePersonRow({ documentName, personName: storedName, personDocuments: rowsForSite(book.personDocuments, site, answers) })
    const plan = quickSendPlan({ existing, source })
    if (plan.kind === 'no-content') throw new Error(quickSendNoContentWords(documentName))
    const documentId = quickSendPlanWrites(plan) ? await materializeQuickSendRow({ personName: storedName, documentName, plan, party: { contactId, name: company.name }, site: paperSiteColumns(site, false) }) : plan.docId
    // A form is filled in ahead from the company's own record and its signer, never from the site.
    const business = businessOf(company)
    await fillAhead(documentId, askFormOfSend({ again: existing?.status === 'sent', plan, row: existing, book: book.book }), async () => siteAskFacts(company, business ? await recordFacts(() => readPartyRecordFacts(business)) : null))
    await sendPersonPaperForSignature({ documentId, mode: 'email', signerEmail: signer.email, signerName: signer.name, signerTitle: '', signingFor: company.name })
  },
}
