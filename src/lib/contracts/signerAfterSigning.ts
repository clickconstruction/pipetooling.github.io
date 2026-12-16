/**
 * The signer's page after signing: whether it offers a way into the app (finding 516, the NDA road's walk).
 *
 * The page said *Thank you* and offered **Sign in**, or a press to `/dashboard` on a device that was signed in. An
 * outside signer has no login and no dashboard: a vendor or a customer who signs a paper is done, and a press that
 * leads into the app sends them to a page that turns them away. The audience is the signing function's own
 * (`paperAudience`): `outside` and `customer` are people on no roster, and `sub` is a person or a company's person who
 * may have a login.
 *
 * A paper signed on the office's device, handed over in person, keeps the way back: that press is for the office,
 * who is signed in there. A signed paper's link opened again has no paper to read, so the function's *already signed*
 * answer says the audience by itself (`signedLinkAudience`); from a function older than that, the page is as it was.
 */
import type { EsignAudience } from '../esignConsent'

/** True when the thank-you page offers no press into the app, and says the signer is done. */
export function signerHasNoAppDoor(audience: EsignAudience | null | undefined, inPerson: boolean): boolean {
  if (inPerson) return false
  return audience === 'customer' || audience === 'outside'
}

/**
 * The audience a signed paper's link answers with when it is opened again, or null when the answer says none: a
 * function from before the answer carried it, or a value this page does not know. Null leaves the page as it was.
 */
export function signedLinkAudience(answer: unknown): EsignAudience | null {
  return answer === 'customer' || answer === 'outside' || answer === 'sub' ? answer : null
}

/** What the page says in place of the press. */
export const SIGNER_DONE_WORDS = 'Nothing more is needed from you. You can close this page.'

/**
 * What the signing function says of the signer's own copy (finding 516, the other half). `sent`: the copy went.
 * `not_sent`: none goes, or the send failed. `pending`: the function stopped waiting before it knew. A function
 * from before this answer sends no such key.
 */
export type SignedCopyAnswer = 'sent' | 'not_sent' | 'pending'

/** What the thank-you page says of a signed copy that went. It is the page's promise, so it is said only when the copy went. */
export const SIGNED_COPY_SENT_WORDS = 'We emailed you a signed copy.'

/**
 * What it says when the function answers that no copy went (finding 722, with 696 and 672; the owner's yes of
 * 2026-12-01). The page a signing code opens tells a signer their copy goes to their email, and a signer who gave a
 * mobile alone, or whose email the mail service refused, read a bare *Thank you* and waited for a copy that was not
 * coming. The line says so and says whom to ask. It names nobody: the page does not know who handed the paper over.
 */
export const SIGNED_COPY_NOT_SENT_WORDS = 'No copy was emailed to you. Ask the person who gave you this paper for one.'

/**
 * The line for the function's answer. `sent`: the copy went. `not_sent`: none goes, as for a paper that is only a
 * link or a signer with no email, or the send failed: the page says so and whom to ask. `pending` and an answer from
 * an older function say nothing: the page does not know, and a line that is not true is worse than no line.
 */
export function signedCopyWords(answer: unknown): string {
  if (answer === 'sent') return SIGNED_COPY_SENT_WORDS
  return answer === 'not_sent' ? SIGNED_COPY_NOT_SENT_WORDS : ''
}
