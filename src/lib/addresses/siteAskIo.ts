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
import { findPartyContacts, makeContactForAddress, readContactForAddress, readPartyContact } from '../documents/paperPartyIo'
import type { PlaceAnswer } from './lookAlikes'
import { paperSiteColumns, personSitePlan, rowsForSite, type PaperSite } from './paperSite'
import type { SiteCompany, SiteCompanySeen } from './siteCompanies'
import { readSiteCompanies, type SiteReach } from './siteCompaniesIo'

export type SiteAskInput = { company: SiteCompany; documentName: string; site: PaperSite; book: AgreementsSendBook; answers: ReadonlyArray<PlaceAnswer> }

export interface SiteAskIo {
  /** The library and every paper that is out, as Send a paper reads them. */
  readBook(): Promise<AgreementsSendBook>
  /** The outside companies on the site's jobs and bids. */
  readCompanies(reach: SiteReach): Promise<SiteCompanySeen[]>
  /** The names a company's papers are kept under: one for each contact that is the company. A read alone. */
  paperNamesOf(company: SiteCompany): Promise<string[]>
  /** Write the paper's row for the site when none can go again, and email the company its link. Throws with the reason. */
  ask(input: SiteAskInput): Promise<void>
}

/** A company that is a record the papers know: a supply house, or the GC as a customer. A trade company is found by its address. */
const recordOf = (c: SiteCompany): { table: 'supply_houses' | 'customers'; id: string } | null => (c.kind === 'supply_house' ? { table: 'supply_houses', id: c.id } : c.kind === 'gc' ? { table: 'customers', id: c.id } : null)

export const supabaseSiteAskIo: SiteAskIo = {
  readBook: () => readAgreementsSendBook(),
  readCompanies: (reach) => readSiteCompanies(reach),
  async paperNamesOf(company) {
    const record = recordOf(company)
    if (record) return (await findPartyContacts(record)).map((id) => partyPaperName(id))
    if (company.kind === 'trade' && company.signer) {
      const known = await readContactForAddress(company.signer.email)
      return known ? [partyPaperName(known.contactId)] : []
    }
    // A roster sub's own paper is filed under the sub's own name, with no party on it.
    if (company.kind === 'sub' && company.signer?.name) return [company.signer.name]
    return []
  },
  async ask({ company, documentName, site, book, answers }) {
    const signer = company.signer
    if (!signer) throw new Error('Nobody to sign is on file.')
    if (company.kind === 'sub') {
      // A sub signs their own paper, with the site named on it. The send fills who they sign for from their company.
      const { plan, signed } = personSitePlan({ documentName, personName: signer.name, book: book.book, personDocuments: book.personDocuments, site, answers })
      if (signed) throw new Error(`${signer.name} signed ${documentName} for this site already.`)
      if (plan.kind === 'no-content') throw new Error(quickSendNoContentWords(documentName))
      const id = quickSendPlanWrites(plan) ? await materializeQuickSendRow({ personName: signer.name, documentName, plan, site: paperSiteColumns(site, false) }) : plan.docId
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
    await sendPersonPaperForSignature({ documentId, mode: 'email', signerEmail: signer.email, signerName: signer.name, signerTitle: '', signingFor: company.name })
  },
}
