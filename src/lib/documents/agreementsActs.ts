/**
 * Documents → Agreements, what a line can do where it sits (punch list #376, the second train). The list began as a
 * read with doors: every act lived in the window a line opened. A paper that waits on a signature is the one the
 * office chases, so its two acts sit on its line: **Send again** emails the person a new signing link, and **Show the
 * signing link** (**Copy the signing link** until punch list #458) hands the link to the office, to text or to show as
 * a code the signer scans. Both go through `send-contract-for-signature`, the sender
 * People → Contracts uses. A job's contract that waits opens its real Contract window, where Resend email, Void & redo
 * and File the signed copy already are.
 *
 * Pure: no React, no supabase. The line's words and doors are `agreementsLedger.ts`; the calls are
 * `contracts/personPaperSendIo.ts`.
 */
import type { AgreementRow } from './agreementsLedger'
import { isPartyAgreementKind, paperSignerFromFacts } from '../contracts/paperParty'

export const SEND_AGAIN_LABEL = 'Send again'
/** The press on a paper that was made and never sent (punch list #403): it opens the same Send window, for a first send. */
export const SEND_LABEL = 'Send'
/** The press that makes a new link and shows it, as a link to copy and a code to scan (punch list #458, step 1). */
export const SHOW_SIGNING_LINK_LABEL = 'Show the signing link'

/**
 * A line's press, named with its paper and who it is with (finding 529, the NDA road's walk): *Show the signing
 * link, Vendor NDA with Tallgrass Supply Co.* The press shows its act alone and the line beside it says the rest, so
 * three papers that waited read the same press three times with nothing to tell them apart. Finding 345's
 * rule: the name begins with the words on the press, so saying what is seen still finds it. Who it is with is in the
 * name because one paper goes to many people. A line with neither keeps the act alone.
 */
export function agreementPressName(press: string, paperName: string | null | undefined, withName: string | null | undefined): string {
  const paper = (paperName ?? '').trim()
  const who = (withName ?? '').trim()
  if (!paper && !who) return press
  if (!paper) return `${press}, with ${who}`
  return who ? `${press}, ${paper} with ${who}` : `${press}, ${paper}`
}

function factOf(row: Pick<AgreementRow, 'facts'>, key: string): unknown {
  return row.facts && typeof row.facts === 'object' ? row.facts[key] : undefined
}

/**
 * Whether a line carries Send again and Show the signing link: a staff, sub or partner paper, or an outside party's
 * (punch list #403), that is out and not signed, and that no newer copy replaced. A trade company's `company_id` paper
 * goes out from its company's row on People → Contracts, or with its trade email in GC mode, so its line opens that row
 * and carries neither.
 */
export function agreementCanBeSentAgain(row: Pick<AgreementRow, 'kind' | 'state' | 'facts'>): boolean {
  if (row.kind !== 'person_agreement' && row.kind !== 'partner_agreement' && !isPartyAgreementKind(row.kind)) return false
  if (row.state !== 'waiting') return false
  return factOf(row, 'status') === 'sent' && factOf(row, 'replaced') !== true
}

/**
 * Whether a line carries **Send**: an outside party's paper that was made and never sent (punch list #403, the owner's
 * first decision). The press opens the Send window on that paper, where the office names the signer and the address.
 * A paper a job requires is sent from its job, and no other kind is listed before it is sent.
 */
export function agreementCanBeSent(row: Pick<AgreementRow, 'kind' | 'state' | 'job_id' | 'facts'>): boolean {
  if (!isPartyAgreementKind(row.kind)) return false
  if (row.state !== 'not_sent' || row.job_id) return false
  return factOf(row, 'status') === 'unsent' && factOf(row, 'replaced') !== true
}

/**
 * Whether a waiting line may carry reminders by email (punch list #376): a staff, sub or partner paper that can be
 * sent again, and since punch list #439 an outside party's too (the owner's answer of 2026-11-30: a vendor is
 * reminded to sign, up to three times). A trade company's own paper carries none: its trade email is its chase.
 */
export function agreementMayHaveReminders(row: Pick<AgreementRow, 'kind' | 'state' | 'facts'>): boolean {
  return (row.kind === 'person_agreement' || row.kind === 'partner_agreement' || isPartyAgreementKind(row.kind)) && agreementCanBeSentAgain(row)
}

/**
 * Whether a job's paper opens the Contract window: a signed one opens it on its record, and one that waits opens it on
 * the job, where it is the live contract. A voided one does not: the window opens on the job's live contract or a new
 * draft, never on a voided record, so that line keeps the preview of the page that went out. Their paper is not one of
 * the window's own rows, so an unsigned one keeps the preview too.
 */
export function agreementOpensContractWindow(row: Pick<AgreementRow, 'kind' | 'state' | 'facts'>): boolean {
  if (row.kind !== 'job_contract' && row.kind !== 'job_warranty' && row.kind !== 'their_paper') return false
  if (factOf(row, 'signed_at') != null) return true
  return row.state === 'waiting' && row.kind !== 'their_paper'
}

/** Who a line's paper is with, for a sentence; a line with no name reads *this person*. */
function who(withName: string | null | undefined): string {
  return (withName ?? '').trim() || 'this person'
}

/**
 * Who the **Signing link** window names for a line: the signer the paper keeps, else who the paper is with (finding
 * 694). The window made from the Send window names the person who signs, so the one made from a line names them too,
 * and never the company in one place and the person in the other.
 */
export function linkWindowName(row: Pick<AgreementRow, 'with_name' | 'facts'>): string | null {
  return paperSignerFromFacts(row.facts).name || (row.with_name ?? '').trim() || null
}

/**
 * The confirm before a new link is made: any new link ends the one before it, so the office hears that before the
 * email already in the signer's inbox stops working. The button names the act. The link is then shown in its own
 * window, as a link to copy and a code to scan (punch list #458, step 1).
 */
export function showSigningLinkConfirm(row: Pick<AgreementRow, 'with_name'> & Partial<Pick<AgreementRow, 'paper_name'>>): { title: string; message: string; confirmLabel: string } {
  // The paper is named as well as who it is with (finding 678): one company can hold two copies that wait.
  const paper = (row.paper_name ?? '').trim()
  const whose = paper ? `${paper} with ${who(row.with_name)}` : who(row.with_name)
  return {
    title: SHOW_SIGNING_LINK_LABEL,
    // *Made before*, not *sent before* (finding 693): the link it ends may have been shown as a code and never sent.
    message: `This makes a new signing link for ${whose}, to copy or to show as a code. The link made before stops working. Nothing is emailed.`,
    confirmLabel: 'Make the link',
  }
}
