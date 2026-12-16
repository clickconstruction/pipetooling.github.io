/**
 * Sending a person's paper to sign: the rules the Send for signature window runs on, wherever it is mounted (People →
 * Contracts, and Documents → Agreements since punch list #376's second train). Who the email goes to by default, who it
 * is from, what an address must look like, and what the app says once the send comes back. Pure: no React, no supabase.
 * The calls are `personPaperSendIo.ts`; the window is `components/contracts/ContractSendWindow.tsx`.
 */

/** A roster row as far as a send needs it. */
export type SendRosterPerson = { id: string; name: string | null; email: string | null }
/** A login row as far as a send needs it. */
export type SendRosterUser = { id: string; name: string | null; email: string | null }

/** How long a signing link works, in days: `send-contract-for-signature` mints it for this long. */
export const PERSON_PAPER_LINK_DAYS = 14

/** The address the window opens on: the roster's for that name, else a login's of that name, else none. */
export function rosterEmailForName(personName: string, people: ReadonlyArray<SendRosterPerson>, users: ReadonlyArray<SendRosterUser>): string {
  const wanted = personName.trim()
  if (!wanted) return ''
  const fromPeople = people.find((p) => (p.name ?? '').trim() === wanted)?.email
  if (fromPeople?.trim()) return fromPeople.trim()
  const fromUsers = users.find((u) => (u.name ?? '').trim() === wanted)?.email
  return fromUsers?.trim() ?? ''
}

/**
 * The one roster person a name finds, or null when it finds none or more than one: the send function files the sent
 * copy and reads the portal address the same way, so the preview shows the portal band only when the email will.
 */
export function onePersonIdForName(personName: string, people: ReadonlyArray<SendRosterPerson>): string | null {
  const wanted = personName.trim()
  if (!wanted) return null
  const matches = people.filter((p) => (p.name ?? '').trim() === wanted)
  return matches.length === 1 ? matches[0]!.id : null
}

/** The staff member pressing send, for the preview's Reply-To and reach line; null with no address on their login. */
export function sendWindowSender(currentUserId: string | null | undefined, users: ReadonlyArray<SendRosterUser>): { name: string; email: string } | null {
  const me = currentUserId ? users.find((u) => u.id === currentUserId) : undefined
  return me?.email ? { name: (me.name ?? '').trim(), email: me.email.trim() } : null
}

/** Why a signer cannot be kept on the paper, in the window's words; null when they can. The paper keeps who signs. */
export function signerNameRefusal(name: string): string | null {
  return name.trim() ? null : 'Enter the name of the person who signs.'
}

/**
 * What the window's Signer name opens on: the name the paper kept from its last send, else the person the paper is
 * filed under. A paper filed under a stored name (a trade company's, a party's) opens the box empty.
 */
export function initialSignerName(kept: string | null | undefined, filedName: string | null | undefined): string {
  const name = (kept ?? '').trim()
  if (name) return name
  const filed = (filedName ?? '').trim()
  return /^(gc-company|party):/.test(filed) ? '' : filed
}

/** Why an address cannot be sent to, in the window's words; null when it can. */
export function signerEmailRefusal(email: string): string | null {
  const typed = email.trim()
  if (!typed) return 'Enter a valid signer email.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) return 'Enter a valid email address.'
  return null
}

/** What `send-contract-for-signature` answered, as the app keeps it. */
export type PersonPaperSendResult = {
  /** The signing link. The email carries it; in link mode it is the office's to hand on. */
  acceptUrl: string | null
  emailed: boolean
  /** Why no email went, when the link was made and the mail was not. */
  emailNote: string | null
}

/**
 * True when the paper stands with a working link and its email did not go (punch list #439). The function still
 * answers ok then, and the row reads as sent, so the window must say it: a toast that named a link for a few seconds
 * read as a send that worked, and the office waited on someone who was never written to.
 */
export function emailDidNotGo(result: PersonPaperSendResult): boolean {
  return !result.emailed && (result.emailNote ?? '').trim() !== ''
}

const endSentence = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`)

/**
 * What the window says when the email did not go: who was not written to, the mail service's own reason, and the two
 * ways on. It stays until the office acts, beside the presses.
 */
export function emailDidNotGoWords(to: string, reason: string | null | undefined): { head: string; reason: string; next: string } {
  const address = to.trim()
  const why = (reason ?? '').trim()
  return {
    head: address ? `The email to ${address} did not go.` : 'The email did not go.',
    reason: why ? `The mail service answered: ${endSentence(why)}` : '',
    next: 'The paper is made and its link works. Fix the address and press Send email again. Or copy the link and send it yourself.',
  }
}

/** The words of that block's presses, and what copying the link says after. */
export const EMAIL_DID_NOT_GO_PRESSES = {
  copy: 'Copy the signing link',
  copied: `Signing link copied. It works for ${PERSON_PAPER_LINK_DAYS} days.`,
  /** The clipboard is closed to the app: the link sits in its box to copy by hand. */
  byHand: 'The link is in the box. Select it and copy it by hand.',
  linkLabel: 'The signing link',
  /** Above the same link drawn as a code (punch list #458). */
  scan: 'Or let them scan this code and sign on their own phone.',
  close: 'Close',
} as const

/**
 * The Send window's second way on (punch list #458, step 3): a code the signer scans, for someone standing there. It
 * makes the paper as Send email does and emails nobody.
 */
export const SHOW_CODE_WORDS = {
  press: 'Show a code to scan',
  busy: 'Making the code…',
  hint: 'A code makes the paper now and emails nobody. They scan it and sign on their own phone.',
  /** Under **Signer email**, where the code's press stands: someone on file needs no address for a code (finding 690). */
  noEmailNeeded: 'Leave it empty to show a code to someone on file.',
  /** Someone on no list has no record until an address starts one. */
  needsEmail: 'Type their email first. Their record starts from the address.',
  /** The paper and its link were made, and who signs was not written on the row. */
  signerNotKept: 'The code is made. The paper did not take the signer’s name.',
} as const

/** Why a code cannot be shown yet, in the window's words; null when it can. An address is checked only when one is typed. */
export function showCodeRefusal(input: { signerName: string; email: string; unlisted: boolean }): string | null {
  const name = signerNameRefusal(input.signerName)
  if (name) return name
  const email = input.email.trim()
  if (!email) return input.unlisted ? SHOW_CODE_WORDS.needsEmail : null
  return signerEmailRefusal(email)
}

/**
 * The note at the head of the Send window for a paper that is already out. A paper that was emailed goes *again* and
 * the link sent before stops working. A paper whose link was only ever made by hand, as one shown as a code, was
 * never emailed: the note then says this is the first email (finding 695). It read *goes to … again … The link sent
 * before stops working* over an empty email box.
 */
export function sendAgainNoteWords(input: { documentName: string; withName: string; firstEmail: boolean }): string {
  if (input.firstEmail) return `${input.documentName} has not been emailed to ${input.withName} yet. This is the first email. The link made before stops working.`
  return `${input.documentName} goes to ${input.withName} again, with a new signing link. The link sent before stops working.`
}

/** The press that sends a paper already out: *again* only when an email went before. */
export function sendAgainPressLabel(firstEmail: boolean): string {
  return firstEmail ? 'Send email' : 'Send the email again'
}

/** The toast after a send from the window: the email went, or a link was made with no email asked for. */
export function sentToastWords(result: PersonPaperSendResult): { words: string; tone: 'success' | 'info' | 'error' } {
  if (result.emailed) return { words: 'Signing link emailed.', tone: 'success' }
  // The window says the rest, and keeps saying it: no link rides a toast that is gone in seconds.
  if (emailDidNotGo(result)) return { words: 'The email did not go. The paper is made and its link works.', tone: 'error' }
  return { words: 'Signing link created.', tone: 'info' }
}
