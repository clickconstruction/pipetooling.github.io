/**
 * **Send to the client**, in the proof packet's window (punch list #439, piece 5, the owner's pick of 2026-11-30: a
 * contact picked from the customer's record, shown in a confirm before it goes). Who can be picked, what the confirm
 * says, and what the window says after. Pure: no React, no supabase. The reads and the send are `siteProofSendIo.ts`;
 * the press is `SiteProofSend.tsx`.
 *
 * The packet goes as the one PDF **Download** makes: the list, then each signed copy. It goes to a person on file at
 * the site's client and to nobody else: no address is typed here. The function reads the address from the record.
 */
import { pluralNoun } from '../batchWords'

export const SEND_TO_CLIENT_LABEL = 'Send to the client…'

/** Who sends a site's proof: the four roles that send a paper. An estimator reads the packet and does not send it. */
export function canSendProof(role: string | null | undefined): boolean {
  return role === 'dev' || role === 'master_technician' || role === 'assistant' || role === 'controller'
}

/** A person on file at the client. */
export type ProofContact = { id: string; name: string; email: string }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * The people on file who can be written to: a name and an address that reads as one, by name. Someone with no address
 * is counted and left out, and the window says how many, so nobody wonders where they went.
 */
export function proofContacts(people: ReadonlyArray<{ id: string; name: string | null; email: string | null }>): { contacts: ProofContact[]; noAddress: number } {
  const contacts: ProofContact[] = []
  let noAddress = 0
  for (const p of people) {
    const name = (p.name ?? '').trim()
    const email = (p.email ?? '').trim()
    if (!name) continue
    if (EMAIL.test(email)) contacts.push({ id: p.id, name, email })
    else noAddress += 1
  }
  return { contacts: contacts.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)), noAddress }
}

const COPY = ['signed copy', 'signed copies'] as const

export const SEND_PROOF_WORDS = {
  /** Over the list of people. */
  who: 'Who gets it?',
  cancel: 'Cancel',
  back: 'Pick someone else',
  reading: 'Reading who is on file…',
  /** No customer is tied to the site. */
  noClient: 'This site has no client on file, so there is nobody to send to. Download the packet and send it yourself.',
  making: 'Making the PDF…',
  sending: 'Sending…',
} as const

/** Under the list: *2 more have no email on file.* '' with none. */
export function noAddressWords(n: number): string {
  if (n <= 0) return ''
  return n === 1 ? '1 more has no email on file.' : `${n} more have no email on file.`
}

/** What the window says when the client's record has nobody to write to, and where one is added. */
export function nobodyToSendWords(clientName: string | null | undefined, noAddress: number): string {
  const client = (clientName ?? '').trim() || 'this client'
  return noAddress > 0
    ? `Nobody on file at ${client} has an email. Add one on the customer’s page, then come back.`
    : `Nobody is on file at ${client} yet. Add a person on the customer’s page, then come back.`
}

/**
 * The confirm, read before anything goes: who gets it and at which address, what the PDF holds, and that an email
 * cannot be taken back. The press names the act and the person.
 */
export function sendProofConfirm(args: { contact: ProofContact; siteName: string | null | undefined; signed: number }): { lines: string[]; confirmLabel: string } {
  const site = (args.siteName ?? '').trim()
  const what = args.signed > 0 ? `the list and ${args.signed} ${pluralNoun(COPY, args.signed)}` : 'the list alone, since no company has signed yet'
  return {
    lines: [
      `${args.contact.name} gets the packet${site ? ` for ${site}` : ''} at ${args.contact.email}.`,
      `It goes as one PDF: ${what}.`,
      'A copy is kept under Documents, Sent copies. An email that went cannot be taken back.',
    ],
    confirmLabel: `Send to ${args.contact.name}`,
  }
}

/** A copy that could not be attached, as the packet's builder names it. */
type Held = { company: string; reason: string }

/** What the window says once the email went: who has it, what it carried, and each copy it went without. */
export function sentProofWords(args: { toName: string; to: string; attached: number; held: ReadonlyArray<Held> }): string {
  const who = args.toName.trim() || args.to.trim()
  const total = args.attached + args.held.length
  const carried = total === 0 ? 'the list' : args.held.length === 0 ? `${args.attached} ${pluralNoun(COPY, args.attached)}` : `${args.attached} of ${total} ${pluralNoun(COPY, total)}`
  const missing = args.held.length > 0 ? ` Not attached: ${args.held.map((h) => `${h.company}: ${h.reason}`).join(' ')}` : ''
  return `Sent to ${who}, with ${carried}. A copy is kept under Documents, Sent copies.${missing}`
}
