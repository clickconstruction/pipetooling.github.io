/**
 * Lives under `_shared` beside `changeOrderBridge.ts`, which reads it, so the dev seat's `plan_change_order` reads the
 * same rules by path (v2.9502); the app reads it through `src/lib/bidDocuments/changeOrderTerms.ts`, which exports it again.
 *
 * The parts of a change order that make it a signable paper: its heading with its number on the
 * bid, the standard terms, and a place for each party to sign. The paper copy from Bids used to
 * end at the schedule with no number, no terms and nowhere to sign, and the draft it handed to
 * Estimates carried blank terms.
 *
 * The terms are short on purpose and say only what the form itself shows: what the amount
 * covers, what happens to an item with no price, when the time changes and when work starts.
 * The draft in Estimates takes them as its terms, where they can still be edited before sending.
 *
 * Pure.
 */

export const CHANGE_ORDER_STANDARD_TERMS: ReadonlyArray<string> = [
  'This change order amends the contract for the project named above. Every other term of the contract stays as it is.',
  'The amount above is the full change to the contract price for the work described, apart from any item listed as not yet priced.',
  'An item listed as not yet priced is priced in writing and agreed by both parties before that work starts.',
  'The contract time changes only as stated above.',
  'Work under this change order starts once both parties have signed it.',
]

export const CHANGE_ORDER_TERMS_HEADING = 'Terms'
export const CHANGE_ORDER_SIGNATURES_HEADING = 'Accepted by'

/** The standard terms as numbered lines of plain text. */
export function changeOrderTermsText(): string {
  return CHANGE_ORDER_STANDARD_TERMS.map((t, i) => `${i + 1}. ${t}`).join('\n')
}

/** The document's heading: "Change Order No. 2", or "Change Order" while its number is not known. */
export function changeOrderHeading(number: number | null | undefined): string {
  return typeof number === 'number' && Number.isInteger(number) && number > 0 ? `Change Order No. ${number}` : 'Change Order'
}

const RULE = '______________________________'
const SHORT_RULE = '______________'

export type SignatureParty = { role: string; name: string }

/** The lines one party signs on: who they are, then signature and date, then the printed name. */
export function signatureBlockLines(party: SignatureParty): string[] {
  const name = party.name.trim()
  return [`${party.role}: ${name && name !== '—' ? name : RULE}`, `Signature: ${RULE}  Date: ${SHORT_RULE}`, `Printed name: ${RULE}`]
}

/** The two parties of a change order written from a bid: the contractor, then the customer the bid names. */
export function changeOrderParties(companyName: string, customerName: string): SignatureParty[] {
  return [
    { role: 'Contractor', name: companyName },
    { role: 'Customer', name: customerName },
  ]
}
