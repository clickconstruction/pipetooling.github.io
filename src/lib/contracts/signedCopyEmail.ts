/**
 * **Email the signed copy…** on a signed paper's record (punch list #458, call 15). The signature emails the signer
 * their copy once, to the address the paper kept. A walk-up off a signing code who gave a mobile and no email got
 * none. This press lets the office send the same PDF on: it opens on the address the paper kept, shows the mobile a
 * walk-up gave so the office can ask them for an address, and says when a copy last went.
 *
 * Pure: the words, who sees the press and what each line reads. The function's own rules are read from its file, so
 * the press refuses in the function's words.
 */
import { canActOnAgreements } from '../documents/agreementsLedger'
import { COPY_RESEND_REFUSALS, copyResendAddress, copyResendPaperRefusal } from '../../../supabase/functions/_shared/signedCopyResend'

export { COPY_RESEND_REFUSALS, copyResendAddress }

export const SIGNED_COPY_EMAIL_WORDS = {
  press: 'Email the signed copy…',
  heading: 'Email the signed copy',
  to: 'Email it to',
  toField: 'the address the copy goes to',
  toHint: 'The same PDF the signer was shown. Nothing on the paper changes.',
  noAddress: 'Type an address',
  mobile: 'Mobile they gave',
  last: 'Copy last emailed',
  never: 'Not yet',
  send: 'Email the copy',
  sending: 'Emailing…',
  cancel: 'Close',
  reading: 'Reading the paper…',
} as const

/** What the press reads of a signed paper. */
export interface SignedCopyFacts {
  status: string | null
  docType: string | null
  /** The address the send or the walk-up kept on the paper. */
  email: string | null
  /** The mobile a walk-up off a signing code gave. */
  mobile: string | null
  /** When a copy last went, by the signature or by this press. */
  sentAt: string | null
}

/** Who sees the press: the four roles that send a paper, and never a training account. */
export function seesSignedCopyEmail(role: string | null | undefined, readOnly: boolean | null | undefined): boolean {
  return canActOnAgreements(role) && !readOnly
}

/** True for a paper whose copy may go: a signed agreement, by the function's own rule. */
export function paperTakesCopyEmail(facts: Pick<SignedCopyFacts, 'status' | 'docType'> | null | undefined): boolean {
  return !!facts && copyResendPaperRefusal({ status: facts.status, doc_type: facts.docType }) === null
}

/** The address the window opens on: the one the paper kept, or '' when it kept none. */
export function copyEmailStart(facts: Pick<SignedCopyFacts, 'email'> | null | undefined): string {
  return copyResendAddress(facts?.email) ?? ''
}

/** Ten digits as a person reads a number, or the words as kept when they are not ten digits. */
export function copyMobileWords(mobile: string | null | undefined): string | null {
  const kept = (mobile ?? '').trim()
  if (!kept) return null
  const digits = kept.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
  return digits.length === 10 ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : kept
}

/** The day a copy last went, as the line prints it, or the words for never. */
export function copyLastSentWords(sentAt: string | null | undefined, timeZone?: string): string {
  const t = sentAt ? Date.parse(sentAt) : NaN
  if (!Number.isFinite(t)) return SIGNED_COPY_EMAIL_WORDS.never
  return new Date(t).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', ...(timeZone ? { timeZone } : {}) })
}

/** What the window says once the copy went. */
export function copyEmailedWords(to: string): string {
  return `The signed copy was emailed to ${to}.`
}
